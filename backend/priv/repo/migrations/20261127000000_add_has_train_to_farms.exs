defmodule Grange.Repo.Migrations.AddHasTrainToFarms do
  @moduledoc false

  use Ecto.Migration

  def change do
    alter table(:farms) do
      add(:has_train, :boolean, null: false, default: true)
    end
  end
end
