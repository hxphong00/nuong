export const auth = {
  key: sessionStorage.getItem("staffKey") || "",
  permissions: [] as string[],
  name: "",
};
export const can = (permission: string) => auth.permissions.includes(permission);
