// Guest vs free-account model for MIA (bé Ngọc chốt 30/12/2026, theo mô hình
// ChatGPT điều chỉnh cho MIA). Wording stays honest about what is live:
// guest history is on this device; account history sync only counts as live
// when the server table answers, so the sync line is status-driven.
export type HistorySyncState = "guest" | "checking" | "synced" | "pending";

export function AccessTiers({
	en,
	sync = "guest",
	compact = false,
}: {
	en: boolean;
	sync?: HistorySyncState;
	compact?: boolean;
}) {
	const t = (vi: string, english: string) => (en ? english : vi);
	const syncLine =
		sync === "synced"
			? t(
					"Lịch sử tài khoản đang đồng bộ, mở máy khác đăng nhập là chat tiếp được.",
					"Account history is syncing; sign in on another device to continue.",
				)
			: sync === "checking"
				? t(
						"MIA đang kiểm tra đồng bộ lịch sử tài khoản…",
						"MIA is checking account history sync…",
					)
				: t(
						"Đồng bộ lịch sử tài khoản đang chờ bật trên máy chủ; lúc này lịch sử vẫn lưu trên máy này.",
						"Account history sync is waiting to be enabled on the server; for now history stays on this device.",
					);
	return (
		<section
			className={compact ? "miaAccessTiers compact" : "miaAccessTiers"}
			aria-label={t("Khách và tài khoản miễn phí", "Guest and free account")}
		>
			<p className="miaAccessIntro">
				{t(
					"Bạn trò chuyện với MIA ngay, không cần đăng ký. Tài khoản miễn phí chỉ thêm tiện ích khi bạn muốn, MIA không ép đăng ký.",
					"Chat with MIA right away, no sign-up needed. A free account only adds conveniences when you want them; MIA never forces sign-up.",
				)}
			</p>
			<div className="miaAccessGrid">
				<article>
					<h3>{t("Khách chưa đăng ký", "Guest, no sign-up")}</h3>
					<ul>
						<li>{t("Trò chuyện với MIA ngay, 20 lượt sâu mỗi ngày để trải nghiệm", "Chat with MIA right away, 20 deep turns a day to experience her")}</li>
						<li>
							{t(
								"Nhiều cuộc trò chuyện, lịch sử tự lưu trên máy này",
								"Many conversations, history auto-saved on this device",
							)}
						</li>
						<li>
							{t(
								"MIA nhớ tên và cách gọi thân thiết trong cuộc trò chuyện",
								"MIA remembers your name and preferred greeting within the conversation",
							)}
						</li>
					</ul>
				</article>
				<article>
					<h3>{t("Tài khoản miễn phí", "Free account")}</h3>
					<ul>
						<li>{t("100 lượt sâu mỗi ngày để nói chuyện nhiều hơn", "100 deep turns a day to talk more")}</li>
						<li>
							{t(
								"Lưu tên hiển thị và ngôn ngữ ưu tiên trong hồ sơ",
								"Save your display name and preferred language in your profile",
							)}
						</li>
						<li>
							{t(
								"Ghi chú bộ nhớ bạn tự thêm, bạn sửa hoặc xóa bất cứ lúc nào",
								"Memory notes you add yourself, editable or deletable anytime",
							)}
						</li>
						<li>{syncLine}</li>
					</ul>
					<p className="miaAccessCta">
						<a className="btn primary" href={en ? "/en/login/" : "/login/"}>
							{t("Đăng ký tài khoản miễn phí", "Create a free account")}
						</a>
					</p>
				</article>
			</div>
			{!compact && (
				<p className="miaAccessNote">
					{t(
						"Đăng ký tài khoản hoàn toàn miễn phí. Bạn cứ trải nghiệm trước, khi nào muốn đồng bộ giữa các thiết bị thì đăng ký sau cũng được.",
						"Creating an account is completely free. Experience MIA first; register later whenever you want cross-device sync.",
					)}
				</p>
			)}
		</section>
	);
}
