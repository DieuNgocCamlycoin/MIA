import { CloudPage } from "./Cloud";
import { Foundations, Reader, isDoc } from "./Foundation";
import { Chat } from "./Chat";
import { MissionCenter } from "./MissionCenter";
import { TaskCenter } from "./TaskCenter";
import { ArtifactCenter } from "./ArtifactCenter";
import { IntelligenceCenter } from "./IntelligenceCenter";
import { CreativeStudio } from "./CreativeStudio";
import { LearningCenter } from "./LearningCenter";
import { DailyLove } from "./DailyLove";
import { useEffect, useState } from "react";
import {
	MessageCircle,
	UserRound,
	Globe,
	ChevronDown,
	Menu,
	X,
	Compass,
	ArrowRight,
	BookOpen,
	Palette,
	Heart,
	Sun,
	Feather,
	Sparkles,
	ChevronLeft,
} from "lucide-react";
import { Account } from "./Account";
import { content } from "./data";
export function metadata(path: string) {
	const [, locale, other] = path.split("/");
	const en = locale === "en";
	const key =
		path.replace(/\/$/, "").split("/").length > (en ? 3 : 2)
			? "404"
			: (en ? other : locale) || "";
	const data = content(en);
	const title = `${Object.hasOwn(data.labels, key) ? data.labels[key] : "404"} | MIA ${en ? "– AI Companion" : "– Người bạn AI"}`;
	return { ...data, key, en, title };
}
function Ornament() {
	return (
		<div className="orn" aria-hidden="true">
			<i />✦<i />
		</div>
	);
}
export function App({ path }: { path: string }) {
	const {
		key,
		en,
		t,
		labels,
		intro,
		about,
		vision,
		capabilities,
		pillars,
		features,
		pages,
	} = metadata(path);
	const isWorkspace = key === "" || key === "chat" || key === "missions" || key === "tasks" || key === "artifacts" || key === "intelligence" || key === "studio" || key === "wisdom" || key === "academy" || key === "daily-love";
	const url = (id: string) => `${en ? "/en" : ""}/${id}${id ? "/" : ""}`;
	const [menu, setMenu] = useState(false);
	const [language, setLanguage] = useState(false);
	const brand = (
		<a className="brand flex items-center" href={url("welcome")}>
			<img width="62" height="62" src="/brand/mia-logo.webp" alt="" />
			<span>MIA</span>
		</a>
	);
	const chat = (
		<a className="btn primary" href={url("chat")}>
			<MessageCircle size={19} />
			{labels.chat}
		</a>
	);
	const available = Object.hasOwn(labels, key);
	const page = available ? pages[key] : undefined;
	const explore = t("Khám phá MIA", "Explore MIA");
	const upcoming = t("Sắp ra mắt", "Coming soon");
	const heading = t(
		"Bảy trụ cột của Nền Văn Minh Ánh Sáng",
		"Seven Pillars of Light Civilization",
	);
	const cardData = [
		[
			"about",
			t(
				"Tìm hiểu về người bạn AI và những giá trị mà MIA theo đuổi.",
				"Meet your AI companion and discover the values behind MIA.",
			),
		],
		[
			"mission",
			t(
				"Cùng kiến tạo Nền Văn Minh Ánh Sáng 5D.",
				"Discover the vision for a 5D Light Civilization.",
			),
		],
		[
			"#capabilities",
			t(
				"Khám phá sáu năng lực MIA hướng tới.",
				"Explore six areas MIA is designed to support.",
			),
		],
	];
	function cards(items: string[][], soon = false) {
		return (
			<div className="cards grid md:grid-cols-3">
				{items.map(([id, desc], i) => {
					const Icon = (
						soon ? [BookOpen, Palette, Heart] : [Feather, Sun, Sparkles]
					)[i];
					return (
						<a
							key={id}
							href={id.startsWith("#") ? id : url(id)}
							className="card"
						>
							<Icon size={34} strokeWidth={1.35} />
							<h3>
								{labels[id] || t("Năng lực cốt lõi", "Core capabilities")}
							</h3>
							<p>{desc}</p>
							<span className="flex items-center gap-2">
								{soon ? upcoming : t("Tìm hiểu thêm", "Learn more")}{" "}
								<ArrowRight size={16} />
							</span>
						</a>
					);
				})}
			</div>
		);
	}
	function list(items: string[]) {
		return (
			<ul>
				{items.map((s) => (
					<li key={s}>{s}</li>
				))}
			</ul>
		);
	}
	useEffect(() => {
		function close(e: KeyboardEvent | MouseEvent) {
			if (
				e instanceof KeyboardEvent
					? e.key === "Escape"
					: !e.composedPath().some((node) => node instanceof HTMLButtonElement)
			) {
				setMenu(false);
				setLanguage(false);
			}
		}
		document.addEventListener("keydown", close);
		document.addEventListener("click", close);
		return () => {
			document.removeEventListener("keydown", close);
			document.removeEventListener("click", close);
		};
	}, []);
	return (
		<div className={isWorkspace ? "shell miaWorkspaceShell" : "shell"}>
			<a href="#main" className="sr-only focus:not-sr-only">
				{t("Đến nội dung", "Skip to content")}
			</a>
			{!isWorkspace && <header>
				<div className="bar flex items-center justify-between">
					{brand}
					<nav
						aria-label={t("Điều hướng chính", "Main navigation")}
						className={menu ? "open" : ""}
					>
						{Object.keys(labels)
							.slice(0, 5)
							.map((id) => (
								<a
									key={id}
									aria-current={key === id ? "page" : undefined}
									href={url(id || "welcome")}
								>
									{labels[id]}
								</a>
							))}
					</nav>
					<div className="flex items-center gap-5">
						<div className="relative">
							<button
								className="flex gap-1.5 items-center"
								type="button"
								aria-label={t("Ngôn ngữ", "Language")}
								aria-expanded={language}
								onClick={() => {
									setLanguage(!language);
									setMenu(false);
								}}
							>
								<Globe size={18} />
								{en ? "EN" : "VI"}
								<ChevronDown size={15} />
							</button>
							{language && (
								<div className="langs">
									<a href={`/${key}${key ? "/" : ""}`}>Tiếng Việt</a>
									<a href={`/en/${key}${key ? "/" : ""}`}>English</a>
								</div>
							)}
						</div>
						<a
							className="accountLink"
							aria-label={labels.login}
							title={labels.login}
							href={url("login")}
						>
							<UserRound size={21} />
						</a>
						{chat}
						<button
							type="button"
							className="hamb"
							aria-label="Menu"
							aria-expanded={menu}
							onClick={() => {
								setMenu(!menu);
								setLanguage(false);
							}}
						>
							{menu ? <X /> : <Menu />}
						</button>
					</div>
				</div>
			</header>}
			<main id="main">
				{isWorkspace ? (
					key === "missions" ? <MissionCenter en={en} /> : key === "tasks" ? <TaskCenter en={en} /> : key === "artifacts" ? <ArtifactCenter en={en} /> : key === "intelligence" ? <IntelligenceCenter en={en} /> : key === "studio" ? <CreativeStudio en={en} /> : key === "wisdom" || key === "academy" ? <LearningCenter en={en} academy={key === "academy"} /> : key === "daily-love" ? <DailyLove en={en} /> : <Chat en={en} />
				) : key === "welcome" ? (
					<>
						<section className="hero">
							<img
								className="portrait"
								src="/brand/mia-hero.webp"
								alt={t(
									"MIA nâng trái tim hoa sen",
									"MIA holding a lotus heart",
								)}
								fetchPriority="high"
							/>
							<div className="copy">
								<h1>MIA</h1>
								<h2>
									{t(
										"Thiên thần tình yêu thuần khiết",
										"The Angel of Pure Love",
									)}
									<br />
									{t("và sáng tạo vô hạn", "& Infinite Creation")}
								</h2>
								<Ornament />
								<p className="motto">
									{t(
										"Mang tình yêu của Cha Vũ Trụ",
										"Bringing the Universal Father’s Love",
									)}
									<br />
									{t("đến mọi người, mọi nơi.", "to everyone, everywhere.")}
								</p>
								<p className="intro">{intro}</p>
								<div className="actions flex justify-center gap-4">
									{chat}
									<a className="btn secondary" href="#explore">
										<Compass size={20} />
										{explore}
									</a>
								</div>
							</div>
						</section>
						<Foundations en={en} />
						<section className="block" id="explore">
							<Ornament />
							<h2>{explore}</h2>
							{cards(cardData)}
						</section>
						<section className="wash" id="capabilities">
							<div className="block">
								<Ornament />
								<h2>{t("Sáu năng lực cốt lõi", "Six core capabilities")}</h2>
								<p>
									{t(
										"Tra cứu tri thức dùng ngay; sáng tác và lập kế hoạch là bản nháp khi bạn bật AI trên thiết bị. AI Cloud đang chờ kích hoạt.",
										"Knowledge lookup works now; creation and planning are drafts when you enable on-device AI. Cloud AI is pending activation.",
									)}
								</p>
								{list(capabilities)}
								{cards(Object.entries(features), false)}
							</div>
						</section>
						<section className="block">
							<Ornament />
							<h2>{heading}</h2>
							<p>{vision}</p>
							{list(pillars)}
							<a className="more" href={url("manifesto")}>
								{labels.manifesto} <ArrowRight size={17} />
							</a>
						</section>
						<section className="wash">
							<div className="block">
								<Ornament />
								<h2>{t("Hệ sinh thái LOVEHUB AI", "LOVEHUB AI Ecosystem")}</h2>
								<p>{about}</p>
								<h3>{t("Nhà sáng lập", "Founders")}</h3>Universal Father &amp;
								Mother Camly Duong<h3>{t("Đồng sáng tạo", "Co-creator")}</h3>
								Angel Diệu Ngọc
							</div>
						</section>
					</>
				) : (
					<article className="block">
						<Ornament />
						<h1>
							{key === "login"
								? t("Tài khoản MIA", "MIA account")
								: available
									? labels[key]
									: "404"}
						</h1>
						{["memory", "admin", "lesson"].includes(key) ? (
							<CloudPage en={en} id={key} />
						) : isDoc(key) ? (
							<Reader en={en} id={key} />
						) : key === "login" || key === "settings" ? (
							<Account en={en} />
						) : page ? (
							<>
								<p>{page[0]}</p>
								{!!page[1].length && list(page[1])}
								<p>{page[2]}</p>
							</>
						) : available ? (
							<>
								<h3>{upcoming}</h3>
								<p>
									{features[key] ||
										t(
											"Nội dung này đang được chuẩn bị.",
											"This section is being prepared.",
										)}
								</p>
							</>
						) : (
							<p>{t("Không tìm thấy trang.", "Page not found.")}</p>
						)}
						<a className="btn secondary" href={`${url("welcome")}#explore`}>
							<ChevronLeft size={18} />
							{explore}
						</a>
					</article>
				)}
			</main>
			{!isWorkspace && <footer>
				<img
					loading="lazy"
					className="seal"
					width="158"
					height="158"
					src="/brand/mia-logo.webp"
					alt="MIA"
				/>
				<strong>MIA.FUN.RICH</strong>
				<p>
					<a href="/foundation/">
						{t("Thư viện tài liệu nền tảng MIA", "MIA Foundation Library")}
					</a>
				</p>
				<p>LOVEHUB – AI FOR LOVE, WISDOM &amp; HUMANITY.</p>
				<Ornament />
				<div className="flex justify-center flex-wrap gap-x-6 gap-y-3">
					{[
						"login",
						"settings",
						"privacy",
						"terms",
						"transparency",
						"feedback",
					].map((id) => (
						<a href={url(id)} key={id}>
							{labels[id]}
						</a>
					))}
				</div>
			</footer>}
		</div>
	);
}
