defmodule Grange.LivestockProduction do
  @moduledoc "Persistent livestock production, butcher orders, and product sales."

  alias Grange.{
    Accounts,
    Barn,
    DayNight,
    FarmAnimal,
    FarmRecord,
    FarmStore,
    Inventory,
    Repo,
    User
  }

  @products %{
    "hen" => {"egg", 1, "chicken", 3},
    "cow" => {"milk", 2, "beef", 8},
    "sheep" => {"wool", 3, "mutton", 5},
    "pig" => {nil, 0, "pork", 5}
  }
  @prices %{
    "egg" => 4,
    "milk" => 12,
    "wool" => 18,
    "chicken" => 5,
    "beef" => 10,
    "mutton" => 8,
    "pork" => 18
  }

  def next_at(species, now \\ System.system_time(:millisecond)) do
    {_product, cycles, _meat, _yield} = Map.fetch!(@products, species)
    if cycles > 0, do: now + cycles * DayNight.cycle_ms()
  end

  def product?(item), do: Map.has_key?(@prices, item)

  def collect(owner, id) do
    mutate_animal(owner, id, fn animal, {product, _, _, _} ->
      if is_nil(product), do: Repo.rollback("Pigs are raised for pork.")
      now = System.system_time(:millisecond)

      if animal.produce_at && animal.produce_at > now do
        Repo.rollback("Animal produce is still growing.")
      end

      if product in ["egg", "milk"],
        do: Inventory.add(owner, product, 1),
        else: Barn.add(owner, product, 1)

      Repo.update!(Ecto.Changeset.change(animal, produce_at: next_at(animal.species, now)))
      product
    end)
  end

  def butcher(owner, species) when is_map_key(@products, species) do
    {_, _, meat, count} = Map.fetch!(@products, species)

    Repo.transaction(
      fn ->
        farm = Repo.get!(FarmRecord, owner)
        carried = Map.get(farm.animals, species, 0)
        if carried < 1, do: Repo.rollback("Bring an animal in your inventory.")

        pending = Map.update(farm.animal_production, species, [], &Enum.drop(&1, 1))

        farm
        |> Ecto.Changeset.change(
          animals: Map.put(farm.animals, species, carried - 1),
          animal_production: pending
        )
        |> Repo.update!()

        Inventory.add(owner, meat, count)
        meat
      end,
      mode: :immediate
    )
    |> refresh(owner)
  end

  def butcher(_owner, _species), do: {:error, "unknown animal"}

  def sell(owner, item, count) when is_integer(count) and count > 0 do
    Repo.transaction(
      fn ->
        user = Repo.get_by!(User, username: owner)

        with :ok <- remove_product(owner, item, count),
             {:ok, balance} <-
               Accounts.apply_balance_delta(user.id, Map.fetch!(@prices, item) * count) do
          balance
        else
          {:error, reason} -> Repo.rollback(reason)
        end
      end,
      mode: :immediate
    )
    |> refresh(owner)
  end

  def sell(_owner, _item, _count), do: {:error, "invalid sale"}

  defp remove_product(owner, item, count) when item in ~w(egg milk chicken beef mutton pork) do
    carried = min(count, Map.get(Inventory.holdings(owner), item, 0))

    with :ok <- take_carried(owner, item, carried) do
      if carried == count, do: :ok, else: Barn.remove(owner, item, count - carried)
    end
  end

  defp remove_product(owner, item, count), do: Barn.remove(owner, item, count)

  defp take_carried(_owner, _item, 0), do: :ok
  defp take_carried(owner, item, count), do: Inventory.take(owner, item, count)

  defp mutate_animal(owner, id, operation) when is_integer(id) do
    Repo.transaction(
      fn ->
        case Repo.get_by(FarmAnimal, id: id, owner: owner) do
          nil -> Repo.rollback("Animal is no longer on your farm.")
          animal -> operation.(animal, Map.fetch!(@products, animal.species))
        end
      end,
      mode: :immediate
    )
    |> refresh(owner)
  end

  defp mutate_animal(_owner, _id, _operation), do: {:error, "invalid animal"}

  defp refresh({:ok, result}, owner) do
    FarmStore.refresh(owner)
    {:ok, result}
  end

  defp refresh(error, _owner), do: error
end
