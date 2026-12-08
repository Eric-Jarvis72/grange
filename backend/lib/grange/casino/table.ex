defmodule Grange.Casino.Table do
  @moduledoc """
  A GenServer owning one live casino table.

  Holds the pure engine state for a single table (`"blackjack"` or `"poker"`)
  and serialises every seat join, leave, and action. Money movements produced
  by the engine are applied through `Grange.Casino.Wallet`, then the new state
  is broadcast on `table:<game>`. The channel redacts each viewer's snapshot, so
  one account only ever sees its own hole cards.

  The table is in-memory and global, like hub presence: it is not persisted and
  resets when the node restarts.
  """

  use GenServer

  alias Grange.Casino.{Blackjack, Poker, Wallet}

  @doc "Starts a table process registered under `:name`."
  def start_link(opts) do
    GenServer.start_link(__MODULE__, opts, name: via(Keyword.fetch!(opts, :name)))
  end

  @doc "Seats `username` and returns their snapshot."
  def join(name, username), do: GenServer.call(via(name), {:join, username})

  @doc "Removes `username` from the table."
  def leave(name, username), do: GenServer.call(via(name), {:leave, username})

  @doc "Applies `action` for `username`, returning their updated snapshot."
  def action(name, username, action, payload) do
    GenServer.call(via(name), {:action, username, action, payload})
  end

  @doc "Resets the table to an empty state (used by tests)."
  def reset(name), do: GenServer.call(via(name), :reset)

  @doc "Builds a viewer-specific snapshot from a broadcast payload."
  def render(%{game: :blackjack, engine: engine, balances: balances}, viewer) do
    Blackjack.snapshot(engine, viewer, Map.get(balances, viewer, 0))
  end

  def render(%{game: :poker, engine: engine, balances: balances}, viewer) do
    Poker.snapshot(engine, viewer, Map.get(balances, viewer, 0))
  end

  defp via(name), do: {:global, {:casino_table, name}}

  @impl true
  def init(opts) do
    game = Keyword.fetch!(opts, :game)
    {:ok, %{game: game, engine: new_engine(game, opts)}}
  end

  @impl true
  def handle_call({:join, username}, _from, state) do
    engine = sit(state.game, state.engine, username)

    if username in engine.order do
      state = %{state | engine: engine}
      data = broadcast(state)
      {:reply, {:ok, render(data, username)}, state}
    else
      {:reply, {:error, "table is full"}, state}
    end
  end

  def handle_call({:leave, username}, _from, state) do
    {engine, effects} = leave_engine(state.game, state.engine, username)
    Wallet.apply_effects(effects)
    state = %{state | engine: engine}
    broadcast(state)
    {:reply, :ok, state}
  end

  def handle_call({:action, username, action, payload}, _from, state) do
    case run(state.game, state.engine, username, action, payload) do
      {:ok, engine, effects} ->
        Wallet.apply_effects(effects)
        state = %{state | engine: engine}
        data = broadcast(state)
        {:reply, {:ok, render(data, username)}, state}

      {:error, reason} ->
        {:reply, {:error, reason}, state}
    end
  end

  def handle_call(:reset, _from, state) do
    {:reply, :ok, %{state | engine: new_engine(state.game, [])}}
  end

  # Broadcasts the new state and returns the rendered payload.
  defp broadcast(state) do
    data = %{
      game: state.game,
      engine: state.engine,
      balances: Wallet.balances(state.engine.order)
    }

    GrangeWeb.Endpoint.broadcast("table:#{state.game}", "tableUpdate", data)
    data
  end

  # --- engine dispatch -----------------------------------------------

  defp new_engine(:blackjack, opts), do: Blackjack.new(deck: Keyword.get(opts, :deck, []))
  defp new_engine(:poker, opts), do: Poker.new(deck: Keyword.get(opts, :deck, []))

  defp sit(:blackjack, engine, username), do: Blackjack.sit(engine, username)
  defp sit(:poker, engine, username), do: Poker.sit(engine, username)

  defp leave_engine(:blackjack, engine, username), do: Blackjack.leave(engine, username)
  defp leave_engine(:poker, engine, username), do: Poker.leave(engine, username)

  defp run(:blackjack, engine, username, "bet", payload),
    do: bet(engine, username, payload["amount"])

  defp run(:blackjack, engine, _username, "deal", _payload) do
    Blackjack.deal(engine, Wallet.balances(engine.order))
  end

  defp run(:blackjack, engine, username, action, _payload)
       when action in ~w(hit stand double split surrender) do
    Blackjack.action(engine, username, String.to_existing_atom(action))
  end

  defp run(:blackjack, engine, _username, "nextHand", _payload) do
    {:ok, Blackjack.next_hand(engine), empty_effects()}
  end

  defp run(:poker, engine, _username, "start", _payload) do
    Poker.start(engine, Wallet.balances(engine.order))
  end

  defp run(:poker, engine, username, "fold", _payload), do: Poker.fold(engine, username)
  defp run(:poker, engine, username, "check", _payload), do: Poker.check(engine, username)
  defp run(:poker, engine, username, "call", _payload), do: Poker.call(engine, username)

  defp run(:poker, engine, username, "raise", payload) do
    Poker.raise_to(engine, username, payload["to"])
  end

  defp run(_game, _engine, _username, _action, _payload), do: {:error, "unknown action"}

  defp bet(engine, username, amount) when is_integer(amount) do
    case Blackjack.set_bet(engine, username, amount) do
      {:ok, engine} -> {:ok, engine, empty_effects()}
      {:error, reason} -> {:error, reason}
    end
  end

  defp bet(_engine, _username, _amount), do: {:error, "invalid bet"}

  defp empty_effects, do: %{debits: %{}, credits: %{}}
end
