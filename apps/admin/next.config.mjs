/** @type {import('next').NextConfig} */
export default {
  // Static files served by the API itself, so there is one origin and no CORS.
  output: "export",
  basePath: "/admin",
  images: { unoptimized: true },
  devIndicators: false,
};
