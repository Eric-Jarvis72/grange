defmodule Grange.FarmActionTest do
  @moduledoc false
  use ExUnit.Case, async: true

  alias Grange.FarmAction

  test "opts/1 normalises crop, animal, and tool fields" do
    opts = %{"crop" => "wheat", "tool" => "scythe"}
    assert FarmAction.opts(opts) == %{crop: "wheat", animal: nil, animal_id: nil, tool: :scythe}
    assert FarmAction.opts(%{}) == %{crop: nil, animal: nil, animal_id: nil, tool: nil}
    assert FarmAction.opts(%{"crop" => "bogus", "tool" => "fork"})[:crop] == nil
    assert FarmAction.opts(%{"animal" => "hen"})[:animal] == "hen"
    assert FarmAction.opts(%{"animal" => "pig"})[:animal] == "pig"
    assert FarmAction.opts(%{"animal" => "dragon"})[:animal] == nil
  end

  test "normalize/1 splits a payload into kind, coordinates, and opts" do
    assert FarmAction.normalize(%{"kind" => "plant", "x" => 3, "y" => "4", "crop" => "wheat"}) ==
             {:ok, :plant, 3, 4, %{crop: "wheat", animal: nil, animal_id: nil, tool: nil}}

    assert FarmAction.normalize(%{"kind" => "till", "x" => 0, "y" => 0}) ==
             {:ok, :till, 0, 0, %{crop: nil, animal: nil, animal_id: nil, tool: nil}}

    assert FarmAction.normalize(%{"kind" => "dance", "x" => 0, "y" => 0}) == :error
    assert FarmAction.normalize(%{"kind" => "till", "x" => "left", "y" => 0}) == :error
    assert FarmAction.normalize(%{"kind" => "till", "x" => 0}) == :error
    assert FarmAction.normalize(nil) == :error
  end
end
