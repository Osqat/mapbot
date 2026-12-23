import { test } from "node:test";
import assert from "node:assert/strict";
import { load } from "./helpers.mjs";

const { modifierLines } = load("modifiers");

test("names the changed settings the way the game does", () => {
  assert.deepEqual(modifierLines({ PlatformSpeedMode: "4", GravityMode: "0", MirrorControls: "False" }),
    ["Moving Block Speed: Fastest"]);
  assert.deepEqual(modifierLines({ WallJumpsDisabled: "True", JetpackMode: "True", DoomsdayLavaMode: "3" }),
    ["Walljumps: Off", "Jetpacks!", "Doomsday Lava: 30 s delay"]);
});

test("default, unknown and out-of-range settings are left out", () => {
  assert.deepEqual(modifierLines({}), []);
  assert.deepEqual(modifierLines({ SomethingNew: "3", PreviewModsInTreehouse: "True", GravityMode: "9", JumpSpeedMode: "x" }), []);
});
