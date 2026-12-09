defmodule Grange.FarmRecord do
  @moduledoc """
  The persisted row for one player's farm: their barn inventory plus the
  tiles that make up their field.

  `Grange.Farm` holds the pure field rules; this module only maps a farm to
  its database row.
  """

  use Ecto.Schema

  @primary_key {:owner, :string, autogenerate: false}
  schema "farms" do
    field(:tomatoes, :integer, default: 0)
    field(:fence_count, :integer, default: 20)
    field(:gate_count, :integer, default: 2)
    field(:storage, :map, default: %{})
    field(:sprinkler_count, :integer, default: 0)
    field(:animal_production, :map, default: %{})
    field(:animals, :map, default: %{})
    field(:land_level, :integer, default: 0)
    field(:is_public, :boolean, default: false)
    field(:sign_text, :string, default: "")
    field(:visitor_edit, :boolean, default: false)
    field(:has_train, :boolean, default: false)
    has_many(:tiles, Grange.Tile, foreign_key: :owner, references: :owner)
    has_many(:barn_items, Grange.BarnItem, foreign_key: :owner, references: :owner)
    timestamps(type: :utc_datetime_usec)
  end

  @type t :: %__MODULE__{
          owner: String.t(),
          tomatoes: non_neg_integer(),
          fence_count: non_neg_integer(),
          gate_count: non_neg_integer(),
          storage: map(),
          sprinkler_count: non_neg_integer(),
          animals: %{optional(String.t()) => non_neg_integer()},
          land_level: non_neg_integer(),
          is_public: boolean(),
          sign_text: String.t(),
          visitor_edit: boolean(),
          has_train: boolean(),
          tiles: [Grange.Tile.t()] | Ecto.Association.NotLoaded.t(),
          barn_items: [Grange.BarnItem.t()] | Ecto.Association.NotLoaded.t(),
          inserted_at: DateTime.t() | nil,
          updated_at: DateTime.t() | nil
        }
end
