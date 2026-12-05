defmodule Grange.Repo.Migrations.AddAnimalFacing do
  use Ecto.Migration

  def change do
    alter table(:farm_animals) do
      add(:facing_right, :boolean, default: false, null: false)
    end
  end
end
