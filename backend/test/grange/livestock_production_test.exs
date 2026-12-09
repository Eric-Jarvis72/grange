defmodule Grange.LivestockProductionTest do
  use ExUnit.Case, async: false
  import Grange.FarmFixtures

  alias Grange.{Barn, FarmAnimal, FarmAnimals, FarmStore, LivestockProduction, Repo}

  setup do
    reset_farm_state()
    full_farm("Alice")
    set_farm!("Alice", animals: %{"sheep" => 1})
    :ok
  end

  test "a sheep keeps its first production time when picked up and put back" do
    assert :ok = FarmAnimals.place("Alice", "sheep", 4, 4)
    assert [%{produce_at: due}] = FarmAnimals.list("Alice")
    assert :ok = FarmAnimals.pickup("Alice", 4, 4)
    assert :ok = FarmAnimals.place("Alice", "sheep", 5, 4)
    assert [%{produce_at: ^due}] = FarmAnimals.list("Alice")
  end

  test "eggs and milk go to the persistent inventory" do
    hen = Repo.insert!(%FarmAnimal{owner: "Alice", species: "hen", x: 4, y: 4})
    cow = Repo.insert!(%FarmAnimal{owner: "Alice", species: "cow", x: 5, y: 4})

    assert {:ok, "egg"} = LivestockProduction.collect("Alice", hen.id)
    assert {:ok, "milk"} = LivestockProduction.collect("Alice", cow.id)
    assert {:error, _} = LivestockProduction.collect("Alice", cow.id)
    assert FarmStore.view("Alice").livestock_goods == %{"egg" => 1, "milk" => 1}
    assert Barn.map("Alice") == %{}
  end

  test "collection pays once and butchering removes the animal once" do
    animal = Repo.insert!(%FarmAnimal{owner: "Alice", species: "sheep", x: 4, y: 4})
    assert {:error, _} = LivestockProduction.collect("Bob", animal.id)
    assert {:ok, "wool"} = LivestockProduction.collect("Alice", animal.id)
    assert {:error, _} = LivestockProduction.collect("Alice", animal.id)
    assert Barn.map("Alice") == %{"wool" => 1}
    set_farm!("Alice", animals: %{})
    assert {:error, _} = LivestockProduction.butcher("Alice", "sheep")
    assert [%{id: id}] = FarmAnimals.list("Alice")
    assert id == animal.id
    assert :ok = FarmAnimals.pickup("Alice", 4, 4)
    assert {:ok, "mutton"} = LivestockProduction.butcher("Alice", "sheep")
    assert {:error, _} = LivestockProduction.butcher("Alice", "sheep")
    assert Barn.map("Alice") == %{"wool" => 1}
    assert FarmStore.view("Alice").livestock_goods == %{"mutton" => 5}
    assert FarmAnimals.list("Alice") == []
  end
end
