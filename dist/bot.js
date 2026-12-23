"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.command = void 0;
exports.createHandler = createHandler;
const discord_js_1 = require("discord.js");
const pipeline_1 = require("./pipeline");
const build = (name, description) => new discord_js_1.SlashCommandBuilder()
    .setName(name)
    .setDescription(description)
    .addStringOption(option => option.setName("code").setDescription("Level code, like ABCD-1234").setRequired(true).setMaxLength(20))
    .addBooleanOption(option => option.setName("secret").setDescription("Only show the reply to you").setRequired(false))
    .toJSON();
exports.command = build("map", "Get a full-size Ultimate Chicken Horse map. This works with the LVLNet 2.0 bot as well!");
const quiet = { parse: [] };
function createHandler(pipeline, allowed, log = console.log) {
    return async (interaction) => {
        if (!interaction.isChatInputCommand() || interaction.commandName !== "map")
            return;
        const started = Date.now();
        let shown = "?"; // only a well-formed code is ever logged
        try {
            if (!allowed(interaction.user.id)) {
                await interaction.reply({ content: "One map every 10 seconds, please.", flags: discord_js_1.MessageFlags.Ephemeral, allowedMentions: quiet });
                return;
            }
            const secret = interaction.options.getBoolean("secret") ?? false;
            await interaction.deferReply(secret ? { flags: discord_js_1.MessageFlags.Ephemeral } : {});
            const input = interaction.options.getString("code", true);
            let outcome, kind = "ok";
            try {
                shown = (0, pipeline_1.normaliseCode)(input);
                outcome = await pipeline.map(input);
            }
            catch (error) {
                outcome = error;
                kind = error?.constructor?.name ?? "Error";
            }
            log(`${interaction.commandName} ${shown} ${kind} ${Date.now() - started}ms`);
            await interaction.editReply({ content: (0, pipeline_1.replyText)(outcome), allowedMentions: quiet });
        }
        catch (error) {
            log(`${interaction.commandName} ${shown} reply-failed ${error?.constructor?.name}`);
        }
    };
}
