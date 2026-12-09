defmodule Grange.Repo.Migrations.AddLivestockProduction do
  use Ecto.Migration

  def change do
    alter table(:farm_animals) do
      add :produce_at, :integer
    end

    alter table(:farms) do
      add :animal_production, :map, null: false, default: %{}
    end
  end
end
