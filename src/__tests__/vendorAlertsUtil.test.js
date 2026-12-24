vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), warning: vi.fn(), error: vi.fn() }) }));

import { toast } from "sonner";
import { isSoundOn, notify, setSoundOn, startRinging, stopRinging } from "../utils/vendorAlerts";

class FakeNode {
  constructor() {
    this.gain = { value: 0, setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() };
    this.frequency = { value: 0 };
  }
  connect() {}
  start() {}
  stop() {}
}
const created = [];
class FakeAudioContext {
  constructor() {
    this.state = "running";
    this.currentTime = 0;
    this.destination = {};
  }
  createGain() { return new FakeNode(); }
  createOscillator() { const n = new FakeNode(); created.push(n); return n; }
  resume() { return Promise.resolve(); }
}

beforeEach(() => {
  window.localStorage.clear();
  window.AudioContext = FakeAudioContext;
  navigator.vibrate = vi.fn();
  created.length = 0;
  vi.clearAllMocks();
});

test("notify shows the right toast, plays a tune and vibrates", () => {
  notify({ kind: "success", title: "New pickup assigned to you", body: "Meena chose you." });
  expect(toast.success).toHaveBeenCalledWith("New pickup assigned to you", expect.objectContaining({ description: "Meena chose you." }));
  expect(created.length).toBe(2);
  expect(navigator.vibrate).toHaveBeenCalled();
});

test("sound can be turned off and stays off on this device", () => {
  expect(isSoundOn()).toBe(true);
  setSoundOn(false);
  expect(isSoundOn()).toBe(false);
  notify({ kind: "warn", title: "Request closed" });
  expect(created.length).toBe(0);
  expect(toast.warning).toHaveBeenCalled();
});

test("ringing repeats until stopped", () => {
  vi.useFakeTimers();
  startRinging("offer:1");
  startRinging("offer:1"); // no double ring
  expect(created.length).toBe(4);
  vi.advanceTimersByTime(3600);
  expect(created.length).toBe(8);
  stopRinging("offer:1");
  vi.advanceTimersByTime(10000);
  expect(created.length).toBe(8);
  vi.useRealTimers();
});
