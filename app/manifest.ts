import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "CrateHost VPS Control Panel",
    short_name: "CrateHost VPS",
    description: "Manage and monitor your CrateHost VPS infrastructure.",
    start_url: "/client",
    scope: "/",
    display: "standalone",
    orientation: "portrait-primary",
    background_color: "#000000",
    theme_color: "#ff6b00",
    categories: ["utilities", "developer tools", "business"],
    icons: [
      {
        src: "/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
    ],
    shortcuts: [
      {
        name: "My Servers",
        short_name: "Servers",
        url: "/client/servers",
      },
      {
        name: "Admin Console",
        short_name: "Admin",
        url: "/admin",
      },
    ],
  };
}
