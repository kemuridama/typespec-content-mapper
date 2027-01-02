import { runContentMapper } from "ts-content-mapper";
import type { Options, Project } from "./mapper.ts";

// stdout carries the protocol, so nothing that runs in this process may print to it.
console.log = console.info = console.debug = console.error;

/**
 * Loads everything that needs the TypeSpec compiler.
 *
 * TypeScript gives up when `initialize` takes more than about 5 seconds, which loading the compiler
 * can do on a slow machine. `openProject` has no such limit, so this must not be a static import.
 */
const loadMapper = () => import("./mapper.ts");

runContentMapper<Options, Project>({
  diagnosticSource: "tsp",
  openProject: async (params, context) => (await loadMapper()).openProject(params, context),
  transform: async (params, context) => (await loadMapper()).transform(params, context),
});
