defmodule Grange.FarmAnimals do
  @moduledoc "Server-owned placement and pickup of livestock."
  import Ecto.Query

  alias Grange.{FarmAnimal, FarmFences, FarmGates, FarmRecord, Land, Repo, Tile}

  alias Grange.LivestockProduction

  @species ~w(cow hen sheep pig)

  def list(owner) do
    Repo.all(
      from(a in FarmAnimal,
        where: a.owner == ^owner,
        order_by: a.id,
        select: %{
          id: a.id,
          species: a.species,
          x: a.x,
          y: a.y,
          facing_right: a.facing_right,
          produce_at: a.produce_at
        }
      )
    )
  end

  def count(owner, species) do
    Repo.aggregate(
      from(a in FarmAnimal, where: a.owner == ^owner and a.species == ^species),
      :count
    )
  end

  def place(owner, species, x, y) when species in @species do
    atomic(fn -> place_animal(owner, species, x, y) end)
  end

  def place(_owner, _species, _x, _y), do: {:error, "unknown animal"}

  defp place_animal(owner, species, x, y) do
    farm = Repo.get!(FarmRecord, owner)

    cond do
      not Land.owned?(x, y, farm.land_level) -> {:error, "buy this land from the mayor first"}
      Map.get(farm.animals, species, 0) <= 0 -> {:error, "no #{species} in inventory"}
      occupied?(owner, x, y) -> {:error, "that spot is occupied"}
      true -> save_place(farm, species, x, y)
    end
  end

  @doc "Saves one completed walk to a neighboring tile."
  def checkpoint(owner, %{"id" => id, "from_x" => from_x, "from_y" => from_y, "x" => x, "y" => y})
      when is_integer(id) and is_integer(from_x) and is_integer(from_y) and
             is_integer(x) and is_integer(y) and abs(from_x - x) + abs(from_y - y) == 1 do
    Repo.transaction(
      fn ->
        case Repo.get_by(FarmAnimal, id: id, owner: owner, x: from_x, y: from_y) do
          nil -> Repo.rollback("animal position changed")
          animal -> save_step(animal, x, y)
        end
      end,
      mode: :immediate
    )
  end

  def checkpoint(_owner, _step), do: {:error, "invalid animal step"}

  defp save_step(animal, x, y) do
    owner = animal.owner
    farm = Repo.get!(FarmRecord, owner)

    if Land.owned?(x, y, farm.land_level) and not occupied?(owner, x, y) and
         open_crossing?(animal, x, y) do
      facing_right = if x == animal.x, do: animal.facing_right, else: x > animal.x
      Repo.update!(Ecto.Changeset.change(animal, x: x, y: y, facing_right: facing_right))
      %{id: animal.id, x: x, y: y, facing_right: facing_right}
    else
      Repo.rollback("animal path is blocked")
    end
  end

  defp open_crossing?(animal, x, y) do
    gates = FarmGates.list(animal.owner)
    posts = MapSet.new(FarmFences.list(animal.owner) ++ Enum.map(gates, &Map.take(&1, [:x, :y])))
    {a, b, direction} = crossing(animal, x, y)

    not (MapSet.member?(posts, a) and MapSet.member?(posts, b)) or
      Enum.any?(gates, &opens_crossing?(&1, posts, a, b, direction))
  end

  defp crossing(%{x: x, y: from_y}, x, y) do
    line = max(from_y, y)
    {%{x: x, y: line}, %{x: x + 1, y: line}, "horizontal"}
  end

  defp crossing(%{x: from_x, y: y}, x, y) do
    line = max(from_x, x)
    {%{x: line, y: y}, %{x: line, y: y + 1}, "vertical"}
  end

  # Match the rendered gate's east-first and north-first hinge choices.
  defp opens_crossing?(
         %{open: true, direction: "horizontal", x: x, y: y},
         posts,
         a,
         b,
         "horizontal"
       ) do
    gate = %{x: x, y: y}
    gate == a or (gate == b and not MapSet.member?(posts, %{x: x + 1, y: y}))
  end

  defp opens_crossing?(%{open: true, direction: "vertical", x: x, y: y}, posts, a, b, "vertical") do
    gate = %{x: x, y: y}
    gate == b or (gate == a and not MapSet.member?(posts, %{x: x, y: y - 1}))
  end

  defp opens_crossing?(_gate, _posts, _a, _b, _direction), do: false

  def pickup(owner, x, y, id \\ nil) do
    atomic(fn ->
      case pickup_target(owner, x, y, id) do
        nil -> {:error, "no animal here"}
        animal -> save_pickup(owner, animal)
      end
    end)
  end

  defp pickup_target(owner, _x, _y, id) when is_integer(id),
    do: Repo.get_by(FarmAnimal, owner: owner, id: id)

  defp pickup_target(owner, x, y, nil), do: Repo.get_by(FarmAnimal, owner: owner, x: x, y: y)
  defp pickup_target(_owner, _x, _y, _invalid), do: nil

  defp occupied?(owner, x, y) do
    Repo.exists?(from(t in Tile, where: t.owner == ^owner and t.x == ^x and t.y == ^y)) or
      Repo.exists?(from(a in FarmAnimal, where: a.owner == ^owner and a.x == ^x and a.y == ^y))
  end

  defp save_place(farm, species, x, y) do
    {produce_at, pending} =
      case Map.get(farm.animal_production, species, []) do
        [timer | rest] -> {timer, rest}
        [] -> {LivestockProduction.next_at(species), []}
      end

    Repo.insert!(%FarmAnimal{
      owner: farm.owner,
      species: species,
      x: x,
      y: y,
      produce_at: produce_at
    })

    remaining = Map.get(farm.animals, species, 0) - 1

    farm
    |> Ecto.Changeset.change(
      animals: Map.put(farm.animals, species, remaining),
      animal_production: Map.put(farm.animal_production, species, pending)
    )
    |> Repo.update!()

    :ok
  end

  defp save_pickup(owner, animal) do
    Repo.delete!(animal)
    farm = Repo.get!(FarmRecord, owner)
    held = Map.get(farm.animals, animal.species, 0)

    farm
    |> Ecto.Changeset.change(
      animals: Map.put(farm.animals, animal.species, held + 1),
      animal_production:
        Map.update(
          farm.animal_production,
          animal.species,
          [animal.produce_at],
          &(&1 ++ [animal.produce_at])
        )
    )
    |> Repo.update!()

    :ok
  end

  defp atomic(operation) do
    result =
      Repo.transaction(
        fn ->
          case operation.() do
            :ok -> :ok
            {:error, reason} -> Repo.rollback(reason)
          end
        end,
        mode: :immediate
      )

    case result do
      {:ok, :ok} -> :ok
      error -> error
    end
  end
end
