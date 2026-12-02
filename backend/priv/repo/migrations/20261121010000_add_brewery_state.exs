defmodule Grange.Repo.Migrations.AddBreweryState do
  @moduledoc """
  Adds the brew batch state to `breweries`.

  The columns are added only when they are missing. This migration originally
  shipped under the same version as `add_farm_catalysts` (so only one of the two
  ran) and was renumbered to a unique timestamp, which makes a database that
  already carries the columns run it again.
  """

  use Ecto.Migration

  def up do
    # SQLite has no `ADD COLUMN IF NOT EXISTS`, so check the table first.
    unless "status" in column_names(), do: add_state_columns()
  end

  def down do
    alter table(:breweries) do
      remove(:last_output_at)
      remove(:last_output)
      remove(:ready_at)
      remove(:started_at)
      remove(:output_item)
      remove(:input_count)
      remove(:input_item)
      remove(:status)
    end
  end

  defp add_state_columns do
    alter table(:breweries) do
      add(:status, :string, null: false, default: "idle")
      add(:input_item, :string)
      add(:input_count, :integer, null: false, default: 0)
      add(:output_item, :string)
      add(:started_at, :integer)
      add(:ready_at, :integer)
      add(:last_output, :string)
      add(:last_output_at, :integer)
    end
  end

  defp column_names do
    %{rows: rows} = Ecto.Adapters.SQL.query!(repo(), "PRAGMA table_info(breweries)", [])
    Enum.map(rows, fn [_cid, name | _rest] -> name end)
  end
end
