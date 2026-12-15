import { describe, expect, it } from "bun:test";
import { EDITOR_SCRIPT } from "../src/editor";

// Run the editor's actual drawing callback, preview scheduler and gesture
// teardown. A render replaces the player, so a stale step can't be committed.
function rehearsal(): {
  arrive(): Promise<void>;
  finish(save: boolean): void;
  renders: string[];
  connect(): void;
  close(): void;
} {
  const script = (first: string, next: string): string => {
    const start = EDITOR_SCRIPT.indexOf(first);
    const end = EDITOR_SCRIPT.indexOf(next, start);
    if (start < 0 || end < 0)
      throw new Error(`Missing editor section: ${first}`);
    return EDITOR_SCRIPT.slice(start, end);
  };
  return new Function(`
    const afterPlay = [], renders = [], families = {}, asked = new Set();
    let id = 0, step = {}, text = 'unchanged', gesture = {step,fields:{at:'30% 40%'}};
    const outlineIds = () => [String(++id)];
    const fetch = async () => ({ok:true,json:async()=>({pieces:{star:id}})});
    const play = () => {
      step = {};
      renders.push(text+':'+families.star);
      afterPlay.forEach(run=>run());
    };
    const fingers = new Map(), imprint = {}, form = {classList:{remove(){}}};
    const settleHandles = () => {}, restorePose = () => {};
    const commitMove = g => {if (g.step === step) {text='moved';play();}};
    const cues = {open:false};
    let tying = null, inlineField = null;
    ${script("let previewPending =", "const draft = () =>")}
    ${script("const readFamilies =", "const needing =")}
    ${script("const finishMove =", "form.addEventListener(")}
    return {renders, arrive:readFamilies, finish:finishMove,
      connect(){cues.open=true;}, close(){cues.open=false;resumePreview();}};
  `)();
}

describe("artwork arriving during a stage edit", () => {
  it("commits against the original player and renders the new artwork exactly once", async () => {
    const studio = rehearsal();
    await studio.arrive();
    expect(studio.renders).toEqual([]);
    studio.finish(true);
    await Promise.resolve();
    expect(studio.renders).toEqual(["moved:1"]);
    await studio.arrive();
    expect(studio.renders).toEqual(["moved:1", "moved:2"]);
  });
  it("catches up with all drawings after Escape, without changing the source", async () => {
    const studio = rehearsal();
    await studio.arrive();
    await studio.arrive();
    expect(studio.renders).toEqual([]);
    studio.finish(false);
    await Promise.resolve();
    expect(studio.renders).toEqual(["unchanged:2"]);
  });
  it("keeps endpoints alive if the gesture hands off to the connection dialog", async () => {
    const studio = rehearsal();
    await studio.arrive();
    studio.finish(false);
    studio.connect();
    await Promise.resolve();
    expect(studio.renders).toEqual([]);
    studio.close();
    await Promise.resolve();
    expect(studio.renders).toEqual(["unchanged:1"]);
  });
});
