defmodule GrangeWeb.FarmChannelStoryline do
  @moduledoc "Storyline channel actions and visitor access checks."

  alias Grange.{FarmRecord, FarmSettings, NpcQuest, Repo}

  @spec check_visitor(String.t(), String.t(), boolean()) :: :ok | {:error, String.t()}
  def check_visitor(owner, username, admin?) do
    cond do
      username == owner or admin? ->
        :ok

      not FarmSettings.public?(owner) ->
        {:error, "farm is private"}

      not has_train?(username) ->
        {:error, "you must obtain the train before visiting other farms"}

      not has_train?(owner) ->
        {:error, "farm is not yet open to visitors"}

      true ->
        :ok
    end
  end

  @spec advance(String.t(), String.t()) :: {:ok, map()} | {:error, String.t()}
  def advance(owner, stage), do: NpcQuest.advance_stage(owner, stage)

  @spec unlock_train(String.t()) :: {:ok, %{farm: map(), npc: map()}} | {:error, String.t()}
  def unlock_train(owner), do: NpcQuest.unlock_train(owner)

  defp has_train?(user) do
    case Repo.get(FarmRecord, user) do
      %FarmRecord{has_train: has} -> has
      _ -> false
    end
  end
end
