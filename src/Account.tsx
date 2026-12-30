import { Eye, EyeOff } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { projectUrl, validateKey } from "./backend";
import { AccessTiers } from "./AccessTiers";
const key = validateKey(import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY);
let pending: Promise<SupabaseClient> | undefined;
export function connect(publicKey: string) {
	pending ??= import("@supabase/supabase-js").then(({ createClient }) =>
		createClient(projectUrl, publicKey, {
			auth: { flowType: "pkce", detectSessionInUrl: false },
			global: {
				fetch: (input, options) => {
					const timeout = AbortSignal.timeout(18000);
					const signal = options?.signal
						? AbortSignal.any([timeout, options.signal])
						: timeout;
					return fetch(input, { ...options, signal });
				},
			},
		}),
	);
	return pending;
}
type Mode = "change" | "login" | "signup" | "forgot" | "confirm" | "reset";
function Password({
	label,
	name,
	en,
	fresh,
}: {
	label: string;
	name: string;
	en: boolean;
	fresh: boolean;
}) {
	const [visible, show] = useState(false);
	return (
		<div className="password">
			<label htmlFor={name}>{label}</label>
			<div>
				<input
					id={name}
					name={name}
					type={visible ? "text" : "password"}
					required
					minLength={fresh ? 10 : 1}
					maxLength={256}
					autoComplete={fresh ? "new-password" : "current-password"}
				/>
				<button
					type="button"
					aria-label={
						(visible ? (en ? "Hide " : "Ẩn ") : en ? "Show " : "Hiện ") +
						label.toLowerCase()
					}
					onClick={() => show(!visible)}
				>
					{visible ? <EyeOff size={19} /> : <Eye size={19} />}
				</button>
			</div>
		</div>
	);
}
export function Account({ en }: { en: boolean }) {
	const t = (vi: string, english: string) => (en ? english : vi);
	const [client, setClient] = useState<SupabaseClient>();
	const auth = client?.auth;
	const [profile, setProfile] = useState<{
		id: string;
		name: string;
		lang: string;
	} | null>();
	const [user, setUser] = useState<User | null>(null);
	const uid = user?.id;
	useEffect(() => {
		setProfile(undefined);
		if (!client || !uid) return;
		let active = true;
		client
			.from("profiles")
			.select("display_name,preferred_language")
			.eq("id", uid)
			.maybeSingle()
			.then(({ data, error }) => {
				if (active)
					setProfile(
						error
							? null
							: {
									id: uid,
									name: data?.display_name ?? "",
									lang: data?.preferred_language ?? (en ? "en" : "vi"),
								},
					);
			});
		return () => {
			active = false;
		};
	}, [client, uid, en]);
	const [mode, setMode] = useState<Mode>("login");
	const [email, setEmail] = useState("");
	const [cooldown, setCooldown] = useState(0);
	const [limited, limit] = useState(false);
	const mailMode = mode === "forgot" || mode === "confirm" || mode === "signup";
	const verified = t(
		"Đã xác minh email. Bạn có thể lưu hồ sơ và ghi chú cá nhân; trò chuyện với MIA không cần tài khoản ở bản trải nghiệm.",
		"Email verified. You can save your profile and personal notes; chatting with MIA needs no account in the experience build.",
	);
	const missingVerifier = t(
		"Liên kết đã hết hạn hoặc được mở ở trình duyệt khác. Hãy thử đăng nhập nếu vừa xác minh email. Để đặt lại mật khẩu, yêu cầu thư mới rồi mở trong cùng trình duyệt.",
		"Invalid or expired link, or different browser. Try signing in if you just confirmed your email. For recovery, request a new link and open it in this browser.",
	);
	const rateNotice = t(
		"MIA đang bị giới hạn gửi email. Lỗi này không cho biết tài khoản đã tồn tại hay chưa. Kiểm tra thư rác và dùng thư mới nhất. Nếu vẫn bị giới hạn sau khi đồng hồ kết thúc, hãy thử lại sau.",
		"Email delivery is rate limited. This does not indicate whether an account exists. Check spam and use the latest message. If still limited after the countdown, try later.",
	);
	function slowDown() {
		limit(true);
		setCooldown(60);
		try {
			sessionStorage.setItem("mia-mail-retry", String(Date.now() + 60000));
		} catch {
			/* optional */
		}
	}
	useEffect(() => {
		try {
			const wait = Math.ceil(
				(Number(sessionStorage.getItem("mia-mail-retry")) - Date.now()) / 1000,
			);
			if (wait > 0 && wait <= 60) {
				setCooldown(wait);
				limit(true);
			}
		} catch {
			/* storage may be blocked */
		}
	}, []);
	useEffect(() => {
		if (!cooldown) {
			limit(false);
			return;
		}
		const timer = setTimeout(() => setCooldown(cooldown - 1), 1000);
		return () => clearTimeout(timer);
	}, [cooldown]);
	function go(next: Mode, notice = "") {
		if (!user) {
			const url = new URL(location.href);
			if (next === "login") url.searchParams.delete("mode");
			else if (next === "confirm" || next === "forgot" || next === "signup")
				url.searchParams.set("mode", next);
			history.replaceState(null, "", url.pathname + url.search);
		}
		setMode(next);
		setMessage(notice);
	}
	const invalid = t(
		"Liên kết đã hết hạn hoặc không hợp lệ. Hãy yêu cầu thư mới và mở trong cùng trình duyệt.",
		"Invalid or expired link. Request a new email and open it in the same browser.",
	);
	const [busy, setBusy] = useState(false);
	const [message, setMessage] = useState("");
	const [failed, setFailed] = useState(false);
	useEffect(() => {
		if (!key) return;
		let live = true;
		let stop: (() => void) | undefined;
		const params = new URLSearchParams(location.search);
		const hash = new URLSearchParams(location.hash.slice(1));
		const code = params.get("code");
		const requested = params.get("mode");
		const bad = [params, hash].some(
			(p) => p.has("error") || p.has("error_code") || p.has("access_token"),
		);
		if (code || bad) history.replaceState(null, "", location.pathname);
		else if (
			requested === "signup" ||
			requested === "forgot" ||
			requested === "confirm"
		)
			setMode(requested);
		connect(key)
			.then(async (client) => {
				if (!live) return;
				let exchanging = !!code && !bad;
				let recovered = false;
				let activeId: string | undefined;
				const { data } = client.auth.onAuthStateChange((event, session) => {
					if (!live) return;
					setUser(session?.user ?? null);
					if (event === "PASSWORD_RECOVERY" && exchanging) {
						recovered = true;
						setMode("reset");
						setMessage("");
					} else if (
						(event === "SIGNED_IN" || event === "INITIAL_SESSION") &&
						session &&
						session.user.id !== activeId
					) {
						if (!exchanging) history.replaceState(null, "", location.pathname);
						setMode("login");
						setMessage("");
					}
					activeId = session?.user.id;
					if (event === "SIGNED_OUT") {
						setMode("login");
						setMessage("");
						setEmail("");
						setCooldown(0);
					}
					if (!exchanging) setClient(client);
				});
				stop = () => data.subscription.unsubscribe();
				if (exchanging && code) {
					const flowId = params.get("sb_flow_id");
					const { error } = await client.auth.exchangeCodeForSession(
						code,
						flowId ? { flowId } : undefined,
					);
					if (!live) return;
					exchanging = false;
					if (error)
						setMessage(
							error.name === "AuthPKCECodeVerifierMissingError"
								? missingVerifier
								: invalid,
						);
					else if (recovered) setMode("reset");
					else {
						setMode("login");
						setMessage(verified);
					}
					setClient(client);
				} else if (bad) setMessage(invalid);
			})
			.catch(() => setFailed(true));
		return () => {
			live = false;
			stop?.();
		};
	}, [invalid, verified, missingVerifier]);
	if (!key || failed)
		return (
			<p role="status">
				{t(
					"Tính năng tài khoản hiện chưa khả dụng.",
					"Accounts are currently unavailable.",
				)}
			</p>
		);
	if (!auth)
		return (
			<p role="status">
				{t("Đang kiểm tra phiên đăng nhập…", "Checking your session…")}
			</p>
		);
	const unavailable = t(
		"Không thể thực hiện yêu cầu. Vui lòng thử lại sau.",
		"Request failed. Please try again later.",
	);
	async function submit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (busy || !auth || !client || (!user && mailMode && limited && cooldown))
			return;
		const form = event.currentTarget;
		const fields = new FormData(form);
		const action = (event.nativeEvent as SubmitEvent).submitter?.getAttribute(
			"value",
		);
		setBusy(true);
		setMessage("");
		try {
			const password = String(fields.get("password") ?? "");
			if (action === "logout") {
				const { error } = await auth.signOut({ scope: "local" });
				if (error) throw error;
				return;
			}
			if ((mode === "signup" && !user) || (reset && user)) {
				if (password.length < 10 || password.length > 256) {
					setMessage(hint);
					return;
				}
				if (password !== fields.get("confirm")) {
					setMessage(
						t("Mật khẩu nhập lại chưa khớp.", "Passwords do not match."),
					);
					form.querySelector<HTMLInputElement>("#confirm")?.focus();
					return;
				}
			}
			if (user && reset) {
				const current = String(fields.get("current") ?? "");
				if (mode === "change") {
					if (!user.email || !current) return;
					if (current === password) {
						setMessage(
							t(
								"Mật khẩu mới phải khác mật khẩu hiện tại.",
								"Choose a different new password.",
							),
						);
						return;
					}
					const checked = await auth.signInWithPassword({
						email: user.email,
						password: current,
					});
					if (checked.error) throw checked.error;
					if (checked.data.user.id !== user.id) throw Error();
				}
				const { error } = await auth.updateUser(
					mode === "change"
						? { password, current_password: current }
						: { password },
				);
				if (error) throw error;
				go(
					"login",
					t(
						"Đã cập nhật mật khẩu. Bạn đang đăng nhập.",
						"Password updated. You are signed in.",
					),
				);
				return;
			}
			if (user) {
				const name = String(fields.get("displayName") ?? "").trim();
				if (!name || name.length > 80) {
					setMessage(
						t(
							"Tên cần có từ 1 đến 80 ký tự.",
							"Enter a name of 1–80 characters.",
						),
					);
					return;
				}
				if (profile?.id !== user.id) return;
				const lang = fields.get("lang") === "en" ? "en" : "vi";
				const { error } = await client
					.from("profiles")
					.upsert({ id: user.id, display_name: name, preferred_language: lang })
					.select("id")
					.single();
				if (error) throw error;
				setProfile({ id: user.id, name, lang });
				setMessage(t("Đã lưu thay đổi.", "Changes saved."));
				return;
			}
			const address = String(fields.get("email") ?? email).trim();
			const redirectTo = location.origin + (en ? "/en/login/" : "/login/");
			const options = { emailRedirectTo: redirectTo };
			if (mode === "forgot" || mode === "confirm") {
				if (cooldown) return;
				const { error } =
					mode === "forgot"
						? await auth.resetPasswordForEmail(address, { redirectTo })
						: await auth.resend({ type: "signup", email: address, options });
				if (error) throw error;
				setCooldown(60);
				setMessage(
					t(
						"Nếu địa chỉ đủ điều kiện, bạn sẽ nhận được email. Kiểm tra cả thư rác và mở liên kết trong trình duyệt này.",
						"If eligible, you’ll receive an email. Check spam too and open the link in this browser.",
					),
				);
			} else if (mode === "signup") {
				const { data, error } = await auth.signUp({
					email: address,
					password,
					options,
				});
				if (error) throw error;
				if (!data.session) {
					setCooldown(60);
					go("confirm", checkEmail);
				}
			} else {
				const { error } = await auth.signInWithPassword({
					email: address,
					password,
				});
				if (error) throw error;
			}
		} catch (error) {
			const { status, code } = error as { status?: number; code?: string };
			if (code === "email_not_confirmed")
				go(
					"confirm",
					t(
						"Bạn cần xác nhận email trước khi đăng nhập.",
						"Confirm your email before signing in.",
					),
				);
			else if (
				(status === 429 || code === "over_email_send_rate_limit") &&
				!user &&
				mailMode
			) {
				slowDown();
				setMessage(rateNotice);
			} else if (code === "invalid_credentials" && mode === "change")
				setMessage(
					t("Mật khẩu hiện tại chưa đúng.", "Incorrect current password."),
				);
			else if (code === "email_address_invalid")
				setMessage(
					t(
						"Địa chỉ email không hợp lệ. Hãy kiểm tra lại.",
						"Check your email address.",
					),
				);
			else if (code === "signup_disabled")
				setMessage(
					t(
						"Hệ thống đang tạm ngừng nhận đăng ký.",
						"Registration is temporarily disabled.",
					),
				);
			else if (
				code === "reauthentication_needed" ||
				code === "reauthentication_not_valid"
			)
				setMessage(
					t(
						"Hãy đăng nhập lại để xác thực trước khi đổi mật khẩu.",
						"Sign in again to verify your identity before changing your password.",
					),
				);
			else if (status === 429)
				setMessage(
					t(
						"Có quá nhiều yêu cầu. Hãy đợi một lúc rồi thử lại.",
						"Too many requests. Wait a little before retrying.",
					),
				);
			else if (code === "weak_password" || code === "same_password")
				setMessage(
					t(
						"Hãy chọn mật khẩu mạnh hơn và khác mật khẩu cũ.",
						"Choose a stronger password different from your old one.",
					),
				);
			else if (code === "user_already_exists" || code === "email_exists")
				go("confirm", checkEmail);
			else if (
				code === "invalid_credentials" ||
				(!user && mode === "login" && status === 400)
			)
				setMessage(
					t("Email hoặc mật khẩu chưa đúng.", "Incorrect email or password."),
				);
			else if (status === 401 || code === "session_not_found")
				setMessage(
					t(
						"Phiên đã hết hạn. Hãy đăng nhập hoặc yêu cầu liên kết mới.",
						"Session expired. Sign in or request another link.",
					),
				);
			else if (
				!navigator.onLine ||
				error instanceof TypeError ||
				(error as Error)?.name === "AuthRetryableFetchError"
			)
				setMessage(
					t(
						"Kết nối bị gián đoạn. Kiểm tra mạng và hộp thư trước khi thử lại.",
						"Connection interrupted. Check your network and inbox before retrying.",
					),
				);
			else setMessage(unavailable);
		} finally {
			setBusy(false);
		}
	}
	const checkEmail = t(
		"Kiểm tra hộp thư và thư rác. Mở liên kết trong trình duyệt này hoặc đăng nhập nếu đã có tài khoản.",
		"Check your inbox and spam. Open the link in this browser or sign in if already registered.",
	);
	const hint = t("Dùng từ 10 đến 256 ký tự.", "Use 10–256 characters.");
	const login = t("Đăng nhập", "Sign in");
	const signup = t("Tạo tài khoản", "Create account");
	const sending = mode === "forgot" || mode === "confirm";
	const reset = !!user && (mode === "reset" || mode === "change");
	const waiting =
		!user && cooldown > 0 && (sending || (limited && mode === "signup"));
	const fresh = !!reset || mode === "signup";
	const title = user
		? reset
			? mode === "change"
				? t("Đổi mật khẩu", "Change password")
				: t("Đặt mật khẩu mới", "Set a new password")
			: t("Hồ sơ của bạn", "Your profile")
		: mode === "forgot"
			? t("Khôi phục mật khẩu", "Reset password")
			: mode === "confirm"
				? t("Xác nhận email", "Confirm email")
				: mode === "signup"
					? signup
					: login;
	return (
		<div className="account">
			<h2>{title}</h2>
			{!user && <AccessTiers en={en} />}
			{user && (
				<div className="identity">
					{user.email}
					{user.email_confirmed_at && (
						<small>✓ {t("Email đã xác minh", "Verified email")}</small>
					)}
				</div>
			)}
			{user && !reset && (
				<div className="accountRoutes">
					<a className="btn primary" href={en ? "/en/chat/" : "/chat/"}>
						{t("Trò chuyện với MIA", "Chat with MIA")}
					</a>
					{import.meta.env.VITE_MIA_CLOUD === "enabled" && (
						<div>
							<a href={en ? "/en/memory/" : "/memory/"}>
								{t("Bộ nhớ", "Memory")}
							</a>{" "}
							·{" "}
							<a href={en ? "/en/admin/" : "/admin/"}>
								{t("Quản trị", "Admin")}
							</a>
						</div>
					)}
				</div>
			)}
			<form method="post" key={(user?.id ?? "guest") + mode} onSubmit={submit}>
				{user && !reset ? (
					<>
						{profile === null ? (
							<p>
								{t(
									"Không thể tải hồ sơ. Hãy tải lại trang.",
									"Could not load profile. Reload this page.",
								)}
							</p>
						) : profile?.id !== user.id ? (
							<p>{t("Đang tải hồ sơ…", "Loading profile…")}</p>
						) : (
							<>
								<label>
									{t("Tên hiển thị", "Display name")}
									<input
										name="displayName"
										autoComplete="nickname"
										defaultValue={profile.name}
										maxLength={80}
										required
									/>
								</label>
								<label>
									{t("Ngôn ngữ ưu tiên", "Preferred language")}
									<select name="lang" defaultValue={profile.lang}>
										<option value="vi">Tiếng Việt</option>
										<option value="en">English</option>
									</select>
								</label>
								<button className="btn primary" type="submit" disabled={busy}>
									{t("Lưu thay đổi", "Save changes")}
								</button>
							</>
						)}
						<button type="button" disabled={busy} onClick={() => go("change")}>
							{t("Đổi mật khẩu", "Change password")}
						</button>
					</>
				) : (
					<>
						{sending && (
							<small>
								{mode === "forgot"
									? t(
											"Nhập email đăng ký để nhận liên kết đặt lại mật khẩu.",
											"Enter your account email to receive a reset link.",
										)
									: t(
											"Chưa nhận được thư? Kiểm tra địa chỉ rồi gửi lại.",
											"No email yet? Check your address and resend.",
										)}
							</small>
						)}
						{!user && (
							<label>
								Email
								<input
									type="email"
									name="email"
									required
									maxLength={254}
									autoComplete="email"
									value={email}
									onChange={(e) => {
										setEmail(e.target.value);
										setMessage("");
									}}
								/>
							</label>
						)}
						{user && mode === "change" && (
							<Password
								en={en}
								fresh={false}
								name="current"
								label={t("Mật khẩu hiện tại", "Current password")}
							/>
						)}
						{!sending && (
							<>
								<Password
									en={en}
									fresh={fresh}
									name="password"
									label={
										reset
											? t("Mật khẩu mới", "New password")
											: t("Mật khẩu", "Password")
									}
								/>
								{fresh && (
									<>
										<small>{hint}</small>
										<Password
											en={en}
											fresh
											name="confirm"
											label={t("Nhập lại mật khẩu", "Confirm password")}
										/>
									</>
								)}
							</>
						)}
						{!user && mode === "login" && (
							<button
								type="button"
								className="forgot"
								disabled={busy}
								onClick={() => go("forgot")}
							>
								{t("Quên mật khẩu?", "Forgot password?")}
							</button>
						)}
						<button
							className="btn primary"
							type="submit"
							disabled={busy || waiting}
						>
							{reset
								? t("Lưu mật khẩu", "Save password")
								: mode === "forgot"
									? t("Gửi liên kết đặt lại", "Send reset link")
									: mode === "confirm"
										? t("Gửi lại thư xác nhận", "Resend confirmation")
										: title}
							{waiting ? ` (${cooldown}s)` : ""}
						</button>
					</>
				)}
				<div role="status">
					{busy
						? t("Đang xử lý…", "Working…")
						: limited && mailMode && !user
							? rateNotice
							: message}
				</div>
				{user ? (
					<>
						{reset && (
							<button type="button" disabled={busy} onClick={() => go("login")}>
								{t("Về hồ sơ", "Back to profile")}
							</button>
						)}
						<button type="submit" value="logout" formNoValidate disabled={busy}>
							{t("Đăng xuất", "Sign out")}
						</button>
					</>
				) : (
					<div className="switchAuth">
						<button
							type="button"
							disabled={busy}
							onClick={() => go(mode === "login" ? "signup" : "login")}
						>
							{mode === "login"
								? signup
								: t("Quay lại đăng nhập", "Back to sign in")}
						</button>
						{mode === "login" && (
							<button
								type="button"
								disabled={busy}
								onClick={() => go("confirm")}
							>
								{t("Gửi lại thư xác nhận", "Resend confirmation")}
							</button>
						)}
					</div>
				)}
			</form>
		</div>
	);
}
