defmodule Grange.Casino.Wallet do
  @moduledoc """
  Server-side money movement for the casino tables.

  The casino is server-authoritative, so a table settles wallet changes itself
  instead of trusting a client delta. Effects are `%{debits: %{user => amt},
  credits: %{user => amt}}` produced by the pure engines; `apply_effects/1`
  writes them in one transaction and clamps debits at zero so a bug can never
  drive a balance negative.
  """

  import Ecto.Query

  alias Grange.{Repo, User}

  @doc "Current wallet balance for a username, or 0 when the account is gone."
  @spec balance(String.t()) :: non_neg_integer()
  def balance(username) do
    case Repo.get_by(User, username: username) do
      nil -> 0
      user -> user.balance
    end
  end

  @doc "Balances for a list of usernames, as a map (missing accounts omitted)."
  @spec balances([String.t()]) :: %{String.t() => non_neg_integer()}
  def balances(usernames) do
    names = Enum.uniq(usernames)

    from(u in User, where: u.username in ^names, select: {u.username, u.balance})
    |> Repo.all()
    |> Map.new()
  end

  @doc "Applies an effect map in a single transaction."
  @spec apply_effects(map()) :: :ok
  def apply_effects(%{debits: debits, credits: credits}) do
    Repo.transaction(fn ->
      Enum.each(debits, fn {username, amount} -> adjust!(username, -amount) end)
      Enum.each(credits, fn {username, amount} -> adjust!(username, amount) end)
    end)

    :ok
  end

  defp adjust!(username, delta) do
    case Repo.get_by(User, username: username) do
      nil ->
        :ok

      user ->
        balance = max(0, user.balance + delta)
        user |> Ecto.Changeset.change(balance: balance) |> Repo.update!()
    end
  end
end
