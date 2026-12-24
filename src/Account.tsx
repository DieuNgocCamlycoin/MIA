import { useEffect, useState, type FormEvent } from "react";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { projectUrl, validateKey } from "./backend";
const key = validateKey(import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY);
let pending: Promise<SupabaseClient> | undefined;
function connect(publicKey: string) {
	pending ??= import("@supabase/supabase-js").then(({ createClient }) =>
		createClient(projectUrl, publicKey, { auth: { flowType: "pkce" } }),
	);
	return pending;
}
export function Account({ en }: { en: boolean }) {
	const t = (vi: string, english: string) => (en ? english : vi);
	const [auth, setAuth] = useState<SupabaseClient["auth"]>();
	const [user, setUser] = useState<User | null>(null);
	const [register, setRegister] = useState(false);
	const [busy, setBusy] = useState(false);
	const [message, setMessage] = useState("");
	const [failed, setFailed] = useState(false);
	useEffect(() => {
		if (!key) return;
		let live = true;
		let stop: (() => void) | undefined;
		connect(key)
			.then((client) => {
				if (!live) return;
				const { data } = client.auth.onAuthStateChange((_event, session) => {
					if (!live) return;
					setUser(session?.user ?? null);
					setAuth(client.auth);
				});
				stop = () => data.subscription.unsubscribe();
			})
			.catch(() => setFailed(true));
		return () => {
			live = false;
			stop?.();
		};
	}, []);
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
		if (busy || !auth) return;
		const form = event.currentTarget;
		const fields = new FormData(form);
		const action = (event.nativeEvent as SubmitEvent).submitter?.getAttribute(
			"value",
		);
		setBusy(true);
		setMessage("");
		try {
			if (user) {
				if (action === "logout") {
					const { error } = await auth.signOut({ scope: "local" });
					if (error) throw error;
					setRegister(false);
					return;
				}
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
				const { error } = await auth.updateUser({
					data: { mia_display_name: name },
				});
				if (error) throw error;
				setMessage(t("Đã lưu tên hiển thị.", "Display name saved."));
				return;
			}
			const email = String(fields.get("email")).trim();
			const password = String(fields.get("password"));
			if (register) {
				const { data, error } = await auth.signUp({
					email,
					password,
					options: {
						emailRedirectTo:
							window.location.origin + (en ? "/en/login/" : "/login/"),
					},
				});
				if (error) throw error;
				if (!data.session) {
					setRegister(false);
					setMessage(
						t(
							"Hãy kiểm tra email để xác nhận tài khoản hoặc đăng nhập nếu đã đăng ký.",
							"Check your email to confirm your account, or sign in if already registered.",
						),
					);
				}
			} else {
				const { error } = await auth.signInWithPassword({ email, password });
				if (error) {
					setMessage(
						error.status === 400
							? t(
									"Kiểm tra email, mật khẩu và trạng thái xác nhận email.",
									"Check your email, password and email confirmation status.",
								)
							: unavailable,
					);
					return;
				}
			}
			form.reset();
		} catch {
			setMessage(unavailable);
		} finally {
			setBusy(false);
		}
	}
	const displayName = user?.user_metadata.mia_display_name;
	const login = t("Đăng nhập", "Sign in");
	const signup = t("Tạo tài khoản", "Create account");
	return (
		<div className="account">
			<form key={user?.id ?? String(register)} onSubmit={submit}>
				{user ? (
					<>
						<p>{user.email}</p>
						<label>
							{t("Tên hiển thị", "Display name")}
							<input
								name="displayName"
								autoComplete="nickname"
								defaultValue={
									typeof displayName === "string" ? displayName : ""
								}
								maxLength={80}
								required
							/>
						</label>
						<button className="btn primary" type="submit" disabled={busy}>
							{t("Lưu thay đổi", "Save changes")}
						</button>
						<button type="submit" value="logout" formNoValidate disabled={busy}>
							{t("Đăng xuất", "Sign out")}
						</button>
					</>
				) : (
					<>
						<label>
							Email
							<input
								name="email"
								type="email"
								required
								maxLength={254}
								autoComplete="email"
							/>
						</label>
						<label>
							{t("Mật khẩu", "Password")}
							<input
								name="password"
								type="password"
								required
								minLength={register ? 10 : 1}
								maxLength={256}
								autoComplete={register ? "new-password" : "current-password"}
							/>
						</label>
						{register && (
							<small>
								{t(
									"Dùng ít nhất 10 ký tự. Supabase Auth quản lý thông tin tài khoản.",
									"Use at least 10 characters. Supabase Auth manages your account.",
								)}
							</small>
						)}
						<button type="submit" disabled={busy} className="btn primary">
							{register ? signup : login}
						</button>
						<button
							type="button"
							disabled={busy}
							onClick={() => {
								setRegister(!register);
								setMessage("");
							}}
						>
							{register ? login : signup}
						</button>
					</>
				)}
			</form>
			<div role="status">{busy ? t("Đang xử lý…", "Working…") : message}</div>
		</div>
	);
}
