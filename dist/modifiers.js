"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.modifierLines = modifierLines;
// The level's changed settings, worded and ordered as the game's own list (Modifiers.GetCurrentModifierListString).
const SPEED = ["", "Slowest", "Slower", "Faster", "Fastest"];
const DOOMSDAY_SECONDS = [0, 0, 15, 30, 45, 60, 90, 120, 150, 180, 210, 240, 270, 300];
const DELAY = DOOMSDAY_SECONDS.map((s, mode) => (mode === 0 ? "" : `${s} s delay`));
// null: a switch, shown by name alone when on. A list: the saved number picks the wording.
const SETTINGS = [
    ["GravityMode", "Gravity", ["", "Low", "High"]],
    ["JumpSpeedMode", "Jump Strength", ["", "Low", "High", "Tiny Hop"]],
    ["MultiJumpMode", "Multi Jump", ["", "Double", "Triple", "Unlimited"]],
    ["PlayerPlayerCollisions", "Players Collide", null],
    ["WallJumpsDisabled", "Walljumps: Off", null],
    ["SprintSpeedMode", "Move Speed", SPEED],
    ["GameSpeedMode", "Game Speed", SPEED],
    ["Frictionless", "Frictionless: On", null],
    ["PostDeathBehaviorMode", "Post-Death Behaviour", ["", "Dead Hop", "Ghost", "Zombie"]],
    ["CharacterSizeMode", "Character Size", ["", "Way Tiny", "Tiny", "Big", "Huge", "Huge"]],
    ["JetpackMode", "Jetpacks!", null],
    ["InvisibilityMode", "Invisible", ["", "When Moving", "When Stationary", "Always"]],
    ["DanceInvincibility", "Dance Invincibility", null],
    ["MirrorControls", "Mirror Controls", null],
    ["PlatformSpeedMode", "Moving Block Speed", SPEED],
    ["RateOfFireMode", "Projectile Rate of Fire", SPEED],
    ["ProjectileSpeedMode", "Projectile Speed", SPEED],
    ["ProjectileExplosionMode", "Projectile Explosions", ["", "Small", "Medium", "Big", "Huge"]],
    ["CameraFlipMode", "Mirror Level", ["", "Flip Left/Right", "Flip Up/Down", "Flip Both"]],
    ["DoomsdayMeteorsMode", "Doomsday Meteors", DELAY],
    ["DoomsdayLavaMode", "Doomsday Lava", DELAY],
];
function modifierLines(mods) {
    return SETTINGS.flatMap(([key, name, values]) => {
        if (!values)
            return mods[key] === "True" ? [name] : [];
        const value = values[Number(mods[key] ?? 0)];
        return value ? [`${name}: ${value}`] : [];
    });
}
