/**
 * A doorbell from the tournament engine to the bot driver.
 *
 * The engine rings it after every move and every new board; the driver (which
 * holds the engines) registers itself here when the bot sweeper starts. The
 * engine therefore never imports engine code, and with no driver registered
 * (tests, scripts) the bell rings into nothing. The driver's sweeper catches
 * anything a missed ring leaves behind.
 */

export type BotTurnListener = (game: { _id: any; tournament: any; whiteKey?: string; blackKey?: string; turn?: string; status?: string }) => void;

declare global {
  // eslint-disable-next-line no-var
  var _botTurnListener: BotTurnListener | undefined;
}

export function setBotTurnListener(listener: BotTurnListener | undefined) {
  globalThis._botTurnListener = listener;
}

export function ringBotTurn(game: any) {
  try {
    if (game && game.status === "active") globalThis._botTurnListener?.(game);
  } catch {
    // A bot must never break a human's move.
  }
}
