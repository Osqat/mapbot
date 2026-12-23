import { MessageFlags, SlashCommandBuilder, type Interaction } from "discord.js";
import { normaliseCode, replyText, type MapResult } from "./pipeline";

const build = (name: string, description: string) => new SlashCommandBuilder()
  .setName(name)
  .setDescription(description)
  .addStringOption(option => option.setName("code").setDescription("Level code, like ABCD-1234").setRequired(true).setMaxLength(20))
  .addBooleanOption(option => option.setName("secret").setDescription("Only show the reply to you").setRequired(false))
  .toJSON();

export const command = build("map", "Get a full-size Ultimate Chicken Horse map. This works with the LVLNet 2.0 bot as well!");

const quiet = { parse: [] };

export function createHandler(pipeline: { map(input: string): Promise<MapResult> },
  allowed: (user: string) => boolean, log: (line: string) => void = console.log) {
  return async (interaction: Interaction): Promise<void> => {
    if (!interaction.isChatInputCommand() || interaction.commandName !== "map") return;
    const started = Date.now();
    let shown = "?";   // only a well-formed code is ever logged
    try {
      if (!allowed(interaction.user.id)) {
        await interaction.reply({ content: "One map every 10 seconds, please.", flags: MessageFlags.Ephemeral, allowedMentions: quiet });
        return;
      }
      const secret = interaction.options.getBoolean("secret") ?? false;
      await interaction.deferReply(secret ? { flags: MessageFlags.Ephemeral } : {});
      const input = interaction.options.getString("code", true);
      let outcome: unknown, kind = "ok";
      try {
        shown = normaliseCode(input);
        outcome = await pipeline.map(input);
      } catch (error) {
        outcome = error;
        kind = (error as object)?.constructor?.name ?? "Error";
      }
      log(`${interaction.commandName} ${shown} ${kind} ${Date.now() - started}ms`);
      await interaction.editReply({ content: replyText(outcome), allowedMentions: quiet });
    } catch (error) {
      log(`${interaction.commandName} ${shown} reply-failed ${(error as object)?.constructor?.name}`);
    }
  };
}
