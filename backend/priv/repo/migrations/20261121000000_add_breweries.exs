defmodule Grange.Repo.Migrations.AddBreweries do
  @moduledoc """
  Adds the brewery ownership table.

  Creates are idempotent because this migration originally shipped under the
  same version as `add_farm_catalysts` (only one of the two ran) and was then
  renumbered to a unique timestamp.
  """

  use Ecto.Migration

  def change do
    create_if_not_exists table(:breweries) do
      add(:owner, references(:farms, column: :owner, type: :string, on_delete: :delete_all),
        null: false
      )

      add(:property, :string, null: false, default: "brewery")
      timestamps(updated_at: false)
    end

    create_if_not_exists(unique_index(:breweries, [:owner, :property]))
  end
end
