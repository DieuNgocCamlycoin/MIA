import { createServer } from "vite";
import { renderToString } from "react-dom/server";
import { createElement } from "react";
import { copyFile, mkdir, writeFile, readFile } from "node:fs/promises";
const server = await createServer({
	mode: "production",
	server: { middlewareMode: true, hmr: false },
	appType: "custom",
});
try {
	const { App, metadata } = await server.ssrLoadModule("/src/App.tsx");
	const template = await readFile("dist/index.html", "utf8");
	for (const lang of ["", "/en"])
		for (const key of Object.keys(metadata("/").labels)) {
			const path = lang + "/" + key;
			const { title, intro, en, pages } = metadata(path);
			await mkdir("dist" + path, { recursive: true });
			await writeFile(
				"dist" + path + "/index.html",
				template
					.replace('lang="vi"', en ? 'lang="en"' : 'lang="vi"')
					.replace("<title>MIA", "<title>" + title)
					.replace(
						'content="MIA AI"',
						'content="' + (pages[key]?.[0] || intro) + '"',
					)
					.replace("<!--app-->", () =>
						renderToString(createElement(App, { path })),
					),
			);
			if (key)
				await copyFile("dist" + path + "/index.html", "dist" + path + ".html");
		}
	await writeFile("dist/404.html", template);
} finally {
	await server.close();
}
