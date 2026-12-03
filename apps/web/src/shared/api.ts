interface ApiContext { staff: boolean; tableToken: string; getStaffKey: () => string }
let context: ApiContext = { staff: false, tableToken: "", getStaffKey: () => "" };
export function configureApi(value: ApiContext) { context = value; }
export class ApiError<T = Record<string, unknown>> extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code: string | undefined,
    public readonly details: T,
  ) { super(message); this.name = "ApiError"; }
}
export async function api<T = unknown>(
  path: string,
  body?: unknown,
): Promise<T> {
  const headers: Record<string, string> = { "X-Table-Token": context.tableToken };
  const staffKey = context.getStaffKey();
  if (context.staff && staffKey) headers.Authorization = "Bearer " + staffKey;
  const options: RequestInit = { headers };
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    options.method = "POST";
    options.body = JSON.stringify(body);
  }
  const response = await fetch(path, options);
  const result = await response.json();
  if (!response.ok) {
    const detail = result?.message ?? result?.error;
    throw new ApiError(typeof detail === "string" ? detail : "Không thể kết nối", response.status, typeof result?.code === "string" ? result.code : undefined, result);
  }
  return result as T;
}
