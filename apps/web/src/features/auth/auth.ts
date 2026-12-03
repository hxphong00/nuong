import { api } from "../../shared/api";
import { auth } from "../../shared/auth";
import { element as $, notice, setHtmlIfChanged } from "../../shared/dom";
import { bindFormSubmit, textInput } from "../../shared/forms";
import { submitButton } from "../../shared/ui";

export function renderLogin(refresh: () => Promise<void>) {
  $("title").textContent = "Điều hành quán";
  $("subtitle").textContent = "Bàn ăn, bếp và thu ngân";
  setHtmlIfChanged($("nav"), "");
  const view = $("view");
  setHtmlIfChanged(
    view,
    `<div class="grid">
      <form id="personal-login" class="panel"><h2>Tài khoản nhân viên</h2>
        ${textInput("Tên đăng nhập", "username", "", 'id="username" required autocomplete="username"')}
        ${textInput("Mật khẩu", "password", "", 'id="password" type="password" required autocomplete="current-password"')}
        ${submitButton("Đăng nhập")}
      </form>
      <form id="login" class="panel"><h2>Mã quản lý quán</h2>
        ${textInput("Mã nhân viên", "pin", "", 'id="pin" type="password" required autocomplete="off"')}
        ${submitButton("Vào ca")}
      </form>
    </div>`,
  );
  bindFormSubmit(view, async (form, fields) => {
    try {
      if (form.id === "personal-login") {
        const result = await api<{ token: string }>("/api/staff/auth/login", {
          username: fields.username,
          password: fields.password,
        });
        auth.key = result.token;
      } else {
        auth.key = fields.pin || "";
      }
      await refresh();
      sessionStorage.setItem("staffKey", auth.key);
      notice("");
    } catch (error) {
      auth.key = "";
      throw error;
    }
  });
}

export async function logout() {
  try {
    await api("/api/staff/auth/logout", {});
  } catch {
    /* Local logout still works when a session has been revoked. */
  } finally {
    sessionStorage.removeItem("staffKey");
    location.reload();
  }
}
