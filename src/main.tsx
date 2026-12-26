import { createRoot, hydrateRoot } from "react-dom/client";
import "@fontsource-variable/inter/index.css";
import "@fontsource-variable/playfair-display/index.css";
import "./style.css";
import { App, metadata } from "./App";
const path = location.pathname;
const root = document.getElementById("root");
if (
	location.hostname === "mia999.pages.dev" &&
	/^\/(en\/)?(login|settings)\/?$/.test(path) &&
	!location.hash &&
	!new URLSearchParams(location.search).has("code")
) {
	const dest = new URL(path, "https://mia.fun.rich");
	const mode = new URLSearchParams(location.search).get("mode");
	if (mode && ["signup", "confirm", "forgot"].includes(mode))
		dest.searchParams.set("mode", mode);
	location.replace(dest.href);
} else if (
	["/", "/en/"].includes(path) &&
	(new URLSearchParams(location.search).has("code") ||
		/[?#&]error(_code)?=/.test(location.search + location.hash))
) {
	location.replace(`${path}login/${location.search}${location.hash}`);
} else if (root) {
	const app = <App path={path} />;
	if (root.children.length && document.title === metadata(path).title)
		hydrateRoot(root, app);
	else {
		document.title = metadata(path).title;
		document.documentElement.lang = metadata(path).en ? "en" : "vi";
		createRoot(root).render(app);
	}
}
