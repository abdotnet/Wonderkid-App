/** @type {import('next').NextConfig} */
export default {
  // Tauri loads static files; there is no Node server inside the app.
  output: "export",
  images: { unoptimized: true },
  devIndicators: false,
};
