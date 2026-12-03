import { isActionBusy, notice } from "./dom";
import { message } from "./format";

function isModalOpen() {
  const modal = document.getElementById("modal") as HTMLDialogElement | null;
  return Boolean(modal?.open);
}

export function poll(
  mount: HTMLElement,
  update: () => Promise<void>,
  intervalMs = 5000,
) {
  let busy = false;
  const timer = window.setInterval(async () => {
    if (!mount.isConnected) {
      window.clearInterval(timer);
      return;
    }
    if (
      document.hidden ||
      busy ||
      isActionBusy() ||
      isModalOpen() ||
      mount.querySelector("button:disabled")
    )
      return;
    busy = true;
    try {
      await update();
    } catch (err) {
      if (mount.isConnected) notice(message(err));
    } finally {
      busy = false;
    }
  }, intervalMs);
}

export function startBackgroundPoll(
  intervalMs: number,
  shouldRun: () => boolean,
  update: () => Promise<void>,
) {
  let busy = false;
  return window.setInterval(async () => {
    if (
      document.hidden ||
      busy ||
      isActionBusy() ||
      isModalOpen() ||
      !shouldRun()
    )
      return;
    busy = true;
    try {
      await update();
    } catch (err) {
      notice(message(err));
    } finally {
      busy = false;
    }
  }, intervalMs);
}
