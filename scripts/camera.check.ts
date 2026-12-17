// node --no-warnings scripts/camera.check.ts. Устройство и разрешение браузера не требуются.
import assert from "node:assert/strict";
import test from "node:test";
import { createCamera, type CameraStatus } from "../src/services/camera.ts";

class FakeTrack extends EventTarget {
  readyState: MediaStreamTrackState = "live";
  stops = 0;
  stop() { this.readyState = "ended"; this.stops++; }
  endExternally() {
    this.readyState = "ended";
    this.dispatchEvent(new Event("ended"));
  }
}

function source() {
  const tracks = [new FakeTrack(), new FakeTrack()];
  return {
    tracks,
    stream: { getTracks: () => tracks, getVideoTracks: () => tracks } as unknown as MediaStream,
    stopped: () => tracks.map((track) => track.stops),
  };
}

function fixture() {
  const requests: PromiseWithResolvers<MediaStream>[] = [];
  const states: CameraStatus[] = [];
  const owner = createCamera(() => {
    const request = Promise.withResolvers<MediaStream>();
    requests.push(request);
    return request.promise;
  }, (status) => states.push(status));
  const page = new EventTarget();
  const unmount = owner.bind(page);
  return { owner, page, unmount, states, requests };
}

function preview(play = async () => {}) {
  return { srcObject: null, play, readyState: 2, videoWidth: 640, paused: true } as unknown as HTMLVideoElement;
}

test("one request and one stream for multiple windows, ref replacement and repeated stop", async () => {
  const { owner, requests, states } = fixture();
  const camera = source();
  let plays = 0;
  const first = preview(async () => { plays++; });
  const second = preview();
  const detach = owner.setVideo(first)!;
  assert.equal(owner.video(), null);
  const ready = owner.start();
  assert.equal(owner.start(), ready);
  requests[0].resolve(camera.stream);
  await ready;
  await owner.start();
  assert.equal(requests.length, 1);
  assert.equal(owner.video(), first);
  detach();
  const detachAgain = owner.setVideo(first)!;
  owner.setVideo(second);
  await Promise.resolve();
  assert.equal(plays, 1);
  assert.equal(first.srcObject, camera.stream);
  assert.equal(second.srcObject, camera.stream);
  detachAgain();
  await Promise.resolve();
  assert.equal(first.srcObject, null);
  assert.equal(owner.video(), second);
  assert.deepEqual(camera.stopped(), [0, 0]);
  owner.stop();
  assert.equal(second.srcObject, null);
  assert.equal(owner.video(), null);
  assert.deepEqual(states, ["requesting", "active", "idle"]);
  owner.stop();
  assert.deepEqual(camera.stopped(), [1, 1]);
});

for (const exit of ["stop", "pagehide", "unmount"]) {
  test(exit + " while permission is pending disposes late tracks without attaching", async () => {
    const { owner, requests, states, page, unmount } = fixture();
    const camera = source();
    const el = preview();
    owner.setVideo(el);
    const ready = owner.start();
    if (exit === "stop") owner.stop();
    if (exit === "pagehide") page.dispatchEvent(new Event("pagehide"));
    if (exit === "unmount") unmount();
    requests[0].resolve(camera.stream);
    await ready;
    assert.deepEqual(camera.stopped(), [1, 1]);
    assert.equal(el.srcObject, null);
    assert.deepEqual(states, ["requesting", "idle"]);
    if (exit !== "stop") {
      await owner.start();
      assert.equal(requests.length, 1);
    }
  });
}

test("late grant and rejection cannot overwrite the newest active camera", async () => {
  const { owner, requests, states } = fixture();
  const old = source(), next = source();
  const el = preview();
  owner.setVideo(el);
  const first = owner.start();
  owner.stop();
  const second = owner.start();
  owner.stop();
  const third = owner.start();
  requests[2].resolve(next.stream);
  await third;
  requests[1].resolve(old.stream);
  requests[0].reject(new DOMException("denied", "NotAllowedError"));
  await Promise.all([first, second]);
  assert.deepEqual(old.stopped(), [1, 1]);
  assert.deepEqual(next.stopped(), [0, 0]);
  assert.equal(el.srcObject, next.stream);
  assert.equal(states.at(-1), "active");
  owner.stop();
  assert.deepEqual(next.stopped(), [1, 1]);
});

test("permission denial, missing device, hardware failure and recovery", async () => {
  const { owner, requests, states } = fixture();
  const errors = { NotAllowedError: "denied", SecurityError: "denied", NotFoundError: "unavailable", NotReadableError: "error" };
  for (const [name, expected] of Object.entries(errors)) {
    const ready = owner.start();
    requests.at(-1)!.reject(new DOMException("request", name));
    await ready;
    assert.equal(states.at(-1), expected);
    assert.equal(owner.video(), null);
  }
  const camera = source();
  const ready = owner.start();
  requests.at(-1)!.resolve(camera.stream);
  await ready;
  assert.equal(states.at(-1), "active");
  camera.tracks[0].endExternally();
  assert.deepEqual(camera.stopped(), [1, 1]);
  assert.equal(states.at(-1), "unavailable");
  owner.stop();
  camera.tracks[0].endExternally();
  assert.equal(states.at(-1), "idle");
});

test("missing API, synchronous denial, already ended stream", async () => {
  const states: CameraStatus[] = [];
  const report = (status: CameraStatus) => states.push(status);
  await createCamera(() => undefined, report).start();
  await createCamera(() => { throw new DOMException("blocked", "SecurityError"); }, report).start();
  const camera = source();
  camera.tracks.forEach((t) => t.endExternally());
  await createCamera(async () => camera.stream, report).start();
  assert.deepEqual(states, ["unavailable", "denied", "requesting", "unavailable"]);
  assert.deepEqual(camera.stopped(), [1, 1]);
});

test("pagehide closes active tracks, pageshow waits for a new start, unmount closes again", async () => {
  const { owner, requests, page, unmount } = fixture();
  const first = source(), second = source();
  const ready = owner.start();
  requests[0].resolve(first.stream);
  await ready;
  page.dispatchEvent(new Event("pagehide"));
  assert.deepEqual(first.stopped(), [1, 1]);
  page.dispatchEvent(new Event("pageshow"));
  assert.equal(requests.length, 1);
  const resumed = owner.start();
  requests[1].resolve(second.stream);
  await resumed;
  unmount();
  assert.deepEqual(second.stopped(), [1, 1]);
  page.dispatchEvent(new Event("pageshow"));
  await owner.start();
  assert.equal(requests.length, 2);
});

test("preview playback failure releases the camera, detached preview cannot kill the next one", async () => {
  const { owner, requests, states } = fixture();
  const old = source(), next = source();
  const playback = Promise.withResolvers<void>();
  const detach = owner.setVideo(preview(() => playback.promise))!;
  const initial = owner.start();
  requests[0].resolve(old.stream);
  await initial;
  detach();
  owner.stop();
  const ready = owner.start();
  requests[1].resolve(next.stream);
  await ready;
  playback.reject(new Error("aborted"));
  await Promise.resolve();
  assert.equal(states.at(-1), "active");
  owner.setVideo(preview(async () => { throw new Error("playback failure"); }));
  await Promise.resolve();
  assert.deepEqual(next.stopped(), [1, 1]);
  assert.equal(states.at(-1), "error");
});
