import starlight from "@astrojs/starlight";
import { defineConfig } from "astro/config";
import starlightLinksValidator from "starlight-links-validator";

const repository = "https://github.com/kemuridama/typespec-content-mapper";

export default defineConfig({
  integrations: [
    starlight({
      customCss: ["./src/styles/theme.css"],
      description: "Import TypeSpec types directly from TypeScript, without code generation.",
      editLink: { baseUrl: `${repository}/edit/main/docs/` },
      // Fails the build when a link leads nowhere
      plugins: [starlightLinksValidator()],
      sidebar: [
        { label: "Getting started", slug: "getting-started" },
        {
          items: [
            "guides/operations",
            "guides/graphql",
            "guides/grpc",
            "guides/custom-types",
            "guides/schemas",
            "guides/bundlers",
          ],
          label: "Guides",
        },
        {
          items: [
            "reference/types",
            "reference/options",
            "reference/limitations",
            "reference/versioning",
          ],
          label: "Reference",
        },
      ],
      social: [{ href: repository, icon: "github", label: "GitHub" }],
      title: "typespec-content-mapper",
    }),
  ],
  site: "https://typespec-content-mapper.kemuridama.jp",
});
