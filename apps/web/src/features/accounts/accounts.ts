import { api } from "../../shared/api";
import { esc, mountView, notice } from "../../shared/dom";
import { bindFormSubmit, selectInput, textInput } from "../../shared/forms";
import { bindActionClick, dataButton, submitButton, type FeatureScreen } from "../../shared/ui";

const roleLabels: Record<string, string> = {
  waiter: "Phục vụ",
  kitchen: "Bếp",
  cashier: "Thu ngân",
  manager: "Quản lý",
};
const roleOptions = Object.entries(roleLabels).map(([value, label]) => ({ value, label }));
type Account = { id: string; username: string; display_name: string; role: string; active: number };

export function createAccounts(): FeatureScreen {
  async function render() {
    const mount = mountView();
    const { accounts } = await api<{ accounts: Account[] }>("/api/staff/auth/accounts");
    if (!mount.isConnected) return;
    mount.innerHTML =
      `<h2>Tài khoản nhân viên</h2><div class="grid">${accounts.map(a => `<article class="card"><h3>${esc(a.display_name)}</h3><p>${esc(a.username)} · ${esc(roleLabels[a.role] || a.role)}</p><p>${a.active ? "Đang hoạt động" : "Đã khóa"}</p>${dataButton(a.active ? "Khóa tài khoản" : "Mở lại tài khoản", { account: a.id, active: a.active ? "0" : "1" }, "")}</article>`).join("") || "<p>Chưa có tài khoản nhân viên.</p>"}</div>` +
      `<form class="panel"><h2>Tạo tài khoản</h2>
        ${textInput("Tên đăng nhập mới", "username", "", 'required maxlength="64" pattern="[A-Za-z0-9_-]+" autocomplete="off"')}
        ${textInput("Tên nhân viên", "display_name", "", 'required maxlength="100"')}
        ${selectInput("Vai trò", "role", roleOptions, "waiter", 'id="account-role"')}
        ${textInput("Mật khẩu ban đầu", "password", "", 'type="password" required minlength="6" maxlength="256" autocomplete="new-password"')}
        ${submitButton("Tạo tài khoản nhân viên")}</form>`;
    bindActionClick(mount, "[data-account]", async (button) => {
      await api("/api/staff/auth/accounts/" + encodeURIComponent(button.dataset.account || "") + "/active", {
        active: button.dataset.active === "1",
      });
      notice("Đã cập nhật trạng thái tài khoản.");
      if (mount.isConnected) await render();
    });
    bindFormSubmit(mount, async (_form, fields) => {
      await api("/api/staff/auth/accounts", fields);
      notice("Đã tạo tài khoản nhân viên.");
      if (mount.isConnected) await render();
    });
  }
  return { render };
}
