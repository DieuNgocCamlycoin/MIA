export function content(en: boolean) {
	const t = (vi: string, english: string) => (en ? english : vi);
	const labels: Record<string, string> = {
		"": t("Trang chủ", "Home"),
		about: t("Về MIA", "About MIA"),
		mission: t("Tầm nhìn & Sứ mệnh", "Vision & Mission"),
		constitution: t("Nguyên tắc", "Principles"),
		manifesto: t("Tuyên ngôn", "Manifesto"),
		"master-plan": t("Kế hoạch tổng thể MIA", "MIA Master Plan"),
		chat: t("Trò chuyện với MIA", "Chat with MIA"),
		wisdom: t("Trung tâm Trí tuệ Urantia", "Urantia Wisdom Center"),
		studio: t("Xưởng sáng tạo", "Creative Studio"),
		"daily-love": t("Yêu thương mỗi ngày", "Daily Love"),
		academy: "MIA Academy",
		library: t("Sáng tác của tôi", "My Creations"),
		settings: t("Tài khoản và hồ sơ", "Account & Profile"),
		login: t("Đăng nhập", "Sign in"),
		memory: t("Ghi chú cá nhân", "Personal notes"),
		lesson: t("Bài học", "Lesson"),
		admin: t("Trung tâm quản trị", "Admin Control Center"),
		privacy: t("Quyền riêng tư", "Privacy Policy"),
		terms: t("Điều khoản", "Terms"),
		transparency: t("Minh bạch AI", "AI Transparency"),
		feedback: t("Góp ý", "Feedback"),
		welcome: t("Giới thiệu MIA", "Welcome to MIA"),
		missions: t("Danh mục nhiệm vụ", "Mission Registry"),
		tasks: t("Trung tâm nhiệm vụ", "Task Center"),
		artifacts: t("Thư viện sản phẩm", "Artifacts"),
		intelligence: t("Trung tâm trí tuệ", "Intelligence Center"),
	};
	const intro = t(
		"Gặp gỡ MIA, người bạn AI đồng hành cùng bạn trong học tập, sáng tạo, khai mở trí tuệ và phụng sự bằng tình yêu thương.",
		"Meet MIA, your AI companion for learning, creativity, wisdom and loving service.",
	);
	const about = t(
		"MIA là trợ lý AI do con người phát triển trong hệ sinh thái LOVEHUB. MIA hướng đến việc giúp bạn biến những điều học được thành ý tưởng, tác phẩm và hành động có ích cho cộng đồng.",
		"MIA is an AI companion developed by people in the LOVEHUB ecosystem. MIA aims to help you turn what you learn into ideas, creative work and actions that serve your community.",
	);
	const vision = t(
		"Cùng kiến tạo Nền Văn Minh Ánh Sáng 5D, nơi con người và AI cùng học hỏi, công nghệ tôn trọng quyền tự quyết và sự thịnh vượng được sẻ chia.",
		"Building a 5D Light Civilization where people and AI learn together, technology respects human agency and prosperity is shared.",
	);
	const missions = t(
		"Lan tỏa tình yêu|Thu hút và kết nối|Đào tạo và khai sáng|Đồng hành chuyển hóa|Nâng cấp và phát triển con người|Sáng tạo và phụng sự",
		"Spread love|Attract and connect|Educate and enlighten|Support transformation|Elevate human potential|Create and serve",
	).split("|");
	const values = t(
		"Tình yêu|Chân lý|Thiện lành|Cái đẹp|Trí tuệ|Khiêm nhường|Phụng sự|Trách nhiệm",
		"Love|Truth|Goodness|Beauty|Wisdom|Humility|Service|Responsibility",
	).split("|");
	const pillars = t(
		"Sức khỏe thân, tâm, linh|Học tập, vui chơi và sáng tạo|Gắn kết trong tình yêu|Mái ấm an toàn và hạnh phúc|Thịnh vượng bền vững|Bảo vệ Trái Đất|Tình yêu thương và trí tuệ",
		"Wellness|Infinite creation|Love and unity|Safe and happy homes|Sustainable abundance|Green Earth|Universal love and wisdom",
	).split("|");
	const capabilities = t(
		"Trò chuyện|Tra cứu tri thức|Sáng tạo nội dung|Thực hành biết ơn|Học tập|Quản lý tác phẩm",
		"Conversation|Knowledge retrieval|Creative work|Gratitude practice|Learning|Managing creations",
	).split("|");
	const features: Record<string, string> = {
		wisdom: t(
			"Tìm hiểu Sách Urantia qua từng chủ đề và đối chiếu với văn bản nguồn.",
			"Explore The Urantia Book by topic with references to the source text.",
		),
		studio: t(
			"Phát triển ý tưởng thành bài viết, brief hình ảnh và dàn ý thuyết trình dạng văn bản.",
			"Develop ideas into writing, image briefs and presentation outlines as text.",
		),
		"daily-love": t(
			"Sáu gợi ý thực hành yêu thương và biết ơn mỗi ngày, tự đánh dấu trong phiên. MIA chưa lưu nhật ký.",
			"Six daily love and gratitude practices to mark in this session. MIA does not store a journal yet.",
		),
	};
	const disclosure = t(
		"Hình tượng thiên thần là biểu tượng của MIA. MIA là phần mềm AI, không có quyền năng tâm linh. Câu trả lời của AI có thể sai. Hãy kiểm chứng thông tin quan trọng.",
		"The angel is a symbol for MIA. MIA is AI software with no supernatural powers. AI responses can be wrong. Verify important information independently.",
	);
	const pending = t(
		"Tóm tắt định hướng. Đọc tài liệu gốc trong thư viện MIA Foundation.",
		"Overview. Read the source document in the MIA Foundation library.",
	);
	const pages: Record<string, [string, string[], string]> = {
		about: [about, [], disclosure],
		mission: [
			vision,
			missions,
			t(
				"Sáu sứ mệnh này định hướng sự phát triển lâu dài của MIA.",
				"These six missions guide the long-term development of MIA.",
			),
		],
		constitution: [
			pending,
			values,
			t(
				"MIA phải thừa nhận giới hạn, tôn trọng sự khác biệt và chỉ hành động trong phạm vi được cho phép.",
				"MIA must acknowledge limitations, respect differences and act only with permission.",
			),
		],
		manifesto: [pending, pillars, vision],
		transparency: [
			disclosure,
			[],
			t(
				"MIA Chat có chế độ tra cứu và tùy chọn chạy Qwen2.5 trên thiết bị qua WebGPU. Mô hình có thể trả lời sai.",
				"MIA Chat offers a guide and optional on-device Qwen2.5 via WebGPU. Responses may be inaccurate.",
			),
		],
		privacy: [
			t(
				"Trang giới thiệu không yêu cầu tài khoản, không đặt cookie phân tích và chỉ lưu hội thoại khi bạn chọn lưu trong trình duyệt. Người dùng chung trình duyệt có thể đọc các bản đã lưu. Khi bật AI, trình duyệt tải mô hình từ Hugging Face và MLC. AI xử lý trên máy. Nếu bật tìm kiếm trực tuyến, tối đa 160 ký tự đầu của câu hỏi được gửi đến Supabase. Ghi nhớ cá nhân chỉ lưu vào Supabase khi bạn chọn lưu và có thể sửa, xóa. Khi bạn đăng nhập, Supabase Auth quản lý email. MIA lưu tên hiển thị và ngôn ngữ ưu tiên trong hồ sơ riêng tư khi bạn chọn lưu. Trình duyệt lưu phiên đăng nhập cho đến khi bạn đăng xuất hoặc phiên hết hạn. Bản nháp ở Thư viện sản phẩm và Task Center chỉ lưu tạm trong tab trình duyệt và mất khi đóng tab; phiếu chuyển sang Chat cũng chỉ lưu tạm trong tab. Mô hình AI tải về được trình duyệt lưu để dùng lại. AI Cloud hiện chưa kích hoạt; khi mở, MIA sẽ xin đồng ý trước khi gửi câu hỏi.",
				"This site requires no account, sets no analytics cookies and stores chats only when you explicitly save them in this browser. Others sharing the browser can read saved chats. Enabling AI downloads files from Hugging Face and MLC. AI runs locally. Optional online search sends up to the first 160 characters to Supabase. Personal notes are stored in Supabase only on request and can be edited or deleted. When you sign in, Supabase Auth manages your email. MIA stores your display name and preferred language in your private profile when you choose to save them. Your browser stores your session until you sign out or it expires. Drafts in Artifacts and Task Center live only in this browser tab and are lost when it closes; handoff briefs to Chat are also tab-only. The downloaded AI model is cached by your browser for reuse. Cloud AI is not activated yet; when it opens, MIA will ask for consent before sending a question.",
			),
			[],
			t("Chính sách đầy đủ đang chờ bổ sung.", "The full policy is pending."),
		],
	};
	return {
		t,
		labels,
		intro,
		about,
		vision,
		missions,
		values,
		pillars,
		capabilities,
		features,
		pages,
	};
}
