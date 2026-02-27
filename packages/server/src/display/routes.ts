import { Hono } from "hono";

const displayHtmlPath = new URL("../../../display/public/index.html", import.meta.url);

const readDisplayHtml = async (): Promise<string | null> => {
  const file = Bun.file(displayHtmlPath);

  if (!(await file.exists())) {
    return null;
  }

  return file.text();
};

export const createDisplayRoutes = () => {
  const routes = new Hono();

  routes.get("/", async (c) => {
    const html = await readDisplayHtml();

    if (html === null) {
      return c.text("Display renderer is unavailable", 503);
    }

    return c.html(html);
  });

  return routes;
};
