/** The module that `loading` imports, or `undefined` when its package is not installed. */
export const optional = async <Module>(loading: Promise<Module>): Promise<Module | undefined> =>
  loading.catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ERR_MODULE_NOT_FOUND") return undefined;
    throw error;
  });
