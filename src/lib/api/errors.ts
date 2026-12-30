export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public headers?: Record<string, string>,
  ) {
    super(message);
  }
}

export const notFoundError = (what = "That item") => new ApiError(404, "not_found", `${what} was not found.`);
export const lockedError = () =>
  new ApiError(403, "module_locked", "Finish the prerequisite modules to open this one.");
