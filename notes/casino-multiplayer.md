# Casino multiplayer tables

Poker and blackjack at the casino are **server-authoritative multiplayer
tables**. This note describes how they fit together. It replaces the earlier
"casino games are entirely client-side" behaviour for these two games; roulette
and slots remain client-side.

## Why

Casino chips are real Grangecoin. A client-authoritative game can only sync a
balance delta (`POST /api/economy/transaction`), which the server trusts. Moving
the two seat-based games to a channel lets the server hold the decks, enforce
turn order, and settle each hand against the wallet itself, and it lets several
players share one table.

## Layout

| Piece | File | Role |
| --- | --- | --- |
| Cards | `backend/lib/grange/casino/cards.ex` | Deck, shuffle, blackjack hand values |
| Poker hands | `backend/lib/grange/casino/poker_hand.ex` | 5-7 card evaluator |
| Blackjack | `backend/lib/grange/casino/blackjack.ex` | Pure multi-seat engine + `BlackjackView` |
| Blackjack deal | `backend/lib/grange/casino/blackjack_deal.ex` | Deck draw/refill helpers |
| Poker | `backend/lib/grange/casino/poker.ex` | Pure multi-seat engine + `PokerView` |
| Poker state | `backend/lib/grange/casino/poker_state.ex` | Stateless state math and hand setup |
| Wallet | `backend/lib/grange/casino/wallet.ex` | Applies effect maps to `users.balance` |
| Table | `backend/lib/grange/casino/table.ex` | One GenServer per table; broadcasts state |
| Channel | `backend/lib/grange_web/channels/table_channel.ex` | `table:blackjack` / `table:poker` |
| Client | `src/world/tableClient.ts` | Channel wrapper |
| Overlays | `src/world/BlackjackOverlay.tsx`, `PokerOverlay.tsx`, `*Seat.tsx` | Render snapshots |
| Contracts | `shared/casino.ts` | Wire types for both games |

The Elixir engines mirror the (now test-only) TypeScript engines in
`src/world/blackjack*.ts` and `src/world/poker*.ts`, the same way `Crops`
mirrors `shared/crops.ts`.

## Protocol

The client joins `table:blackjack` or `table:poker` (a signed-in socket is
required). The join reply and every push carry `%{snapshot: <view>}`.

- Blackjack events: `bet` `{amount}`, `deal`, `hit`, `stand`, `double`,
  `split`, `surrender`, `nextHand`.
- Poker events: `start`, `fold`, `check`, `call`, `raise` `{to}`.

All events go through `handle_in("action", %{"action" => name, ...})`. The table
GenServer applies the action, settles any wallet movement through
`Grange.Casino.Wallet`, and broadcasts the new state on `table:<game>`.

`TableChannel.handle_out/3` **redacts per recipient**: a poker seat's hole cards
are only sent to their owner (or to everyone at showdown), and the blackjack
dealer's hole card is hidden during play. The raw broadcast (which holds every
card) never reaches a client.

## Wallet settlement

Engines are pure and return effects:
`%{debits: %{user => amt}, credits: %{user => amt}}`. The table applies them in
one transaction, clamping debits at zero. The viewer's `balance` rides in the
snapshot and the client mirrors it with `economy.setBalance` (no delta is
reported, so it cannot echo back). Admins are not special-cased here; they have
a large balance.

## Blackjack rules

- Any number of seats. A round starts once **every seated player has a bet**;
  a mid-round joiner waits for the next hand.
- Hands resolve in seat order, then the dealer draws once (hits below 17 and on
  soft 17) and every hand settles. Naturals resolve on the deal.
- Standard hit / stand / double / split (to four hands) / surrender. Payouts:
  natural 3:2, win 1:1, push, surrender 1:2.

## Poker rules

- 2-6 seats, no-limit Texas Hold'em, blinds 5/10, private cards, shared board.
- **Single pot, no side pots.** A bet/raise is capped to the smallest remaining
  stack among live opponents, so every caller can always match and the pot never
  needs splitting. A big stack cannot force a short stack all-in for more than
  it has. Documented in the module doc.
- Showdown uses the mirrored evaluator; ties split the pot (remainder to the
  first tied seat in order).

## Testing

- `backend/test/grange/casino/*` — cards, evaluator, and both engines (pure,
  `async: true`, scripted decks).
- `backend/test/grange_web/channels/table_channel_test.exs` — join/auth,
  bet+deal, and two-seat poker start. Resets the global tables in `setup`.
- `e2e/casino.spec.ts` — blackjack solo, and poker with two isolated players.

Tables are global, in-memory singletons (like hub presence) started in the
application supervision tree. They are **not** persisted and reset on node
restart; the test suite resets them explicitly.
