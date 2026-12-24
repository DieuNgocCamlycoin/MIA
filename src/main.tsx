import { createRoot, hydrateRoot } from "react-dom/client";
import "@fontsource-variable/inter/index.css";
import "@fontsource-variable/playfair-display/index.css";
import "./style.css";
import { App, metadata } from "./App";
const path = location.pathname;
const root = document.getElementById("root");
if (root) {
	const app = <App path={path} />;
	if (root.children.length && document.title === metadata(path).title)
		hydrateRoot(root, app);
	else {
		document.title = metadata(path).title;
		document.documentElement.lang = metadata(path).en ? "en" : "vi";
		createRoot(root).render(app);
	}
}
