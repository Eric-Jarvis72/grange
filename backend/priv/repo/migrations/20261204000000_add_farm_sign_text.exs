defmodule Grange.Repo.Migrations.AddFarmSignText do
  use Ecto.Migration

  def change do
    alter table(:farms) do
      add :sign_text, :string, null: false, default: ""
    end
  end
end
