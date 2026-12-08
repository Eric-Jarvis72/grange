defmodule GrangeWeb.Router do
  @moduledoc false

  use Phoenix.Router

  pipeline :api do
    plug(:accepts, ["json"])
    plug(:fetch_session)
  end

  # Omits `:accepts` so unmatched /api routes always get a JSON 404, even when
  # the request advertises `text/html` (e.g. browser navigation).
  pipeline :api_fallback do
    plug(:fetch_session)
  end

  scope "/api", GrangeWeb do
    pipe_through(:api)

    post("/auth/register", AuthController, :register)
    post("/auth/login", AuthController, :login)
    post("/auth/logout", AuthController, :logout)
    get("/auth/me", AuthController, :me)
    post("/auth/verify-email", AuthController, :verify_email)
    post("/auth/resend-verification", AuthController, :resend_verification)
    post("/auth/request-password-reset", AuthController, :request_password_reset)
    post("/auth/reset-password", AuthController, :reset_password)

    post("/economy/transaction", EconomyController, :transaction)
    post("/casino/slots/spin", EconomyController, :spin_slots)
    post("/casino/roulette/spin", EconomyController, :spin_roulette)
    get("/casino/blackjack", EconomyController, :blackjack)
    post("/casino/blackjack", EconomyController, :blackjack_action)
    get("/casino/poker", EconomyController, :poker)
    post("/casino/poker", EconomyController, :poker_action)
    post("/livestock/buy", LivestockController, :buy)
    get("/bank/balance", BankController, :balance)
    post("/bank/transfer", BankController, :transfer)
    post("/land/buy", BankController, :buy_land)

    get("/inventory", InventoryController, :index)
    put("/inventory", InventoryController, :replace)
    post("/inventory/buy", InventoryController, :buy)
    post("/admin/item", InventoryController, :admin_grant)

    post("/hardware/buy", HardwareController, :buy)

    get("/voice/ice", VoiceController, :ice)

    get("/realtor", RealtorController, :index)
    post("/realtor/build", RealtorController, :build)

    get("/state", HealthController, :state)

    # Test hooks: let e2e runs start from a clean slate, jump the farmhand
    # quest forward, and read back the verification/reset links the console
    # mailer captured. Compiled out of production builds.
    if Application.compile_env(:grange, :enable_test_routes, false) do
      post("/reset", HealthController, :reset)
      post("/dev/npc", DevController, :npc)
      post("/dev/fund-wallet", DevController, :fund_wallet)
      post("/dev/admin", DevController, :promote)
      post("/dev/item", DevController, :item)
      post("/dev/dawn", DevController, :dawn)
      post("/dev/train", DevController, :train)
      get("/auth/mailbox", AuthController, :mailbox)
    end
  end

  # Catch unmatched /api routes here, before the SPA fallback below.
  scope "/api", GrangeWeb do
    pipe_through(:api_fallback)

    match(:*, "/*path", FallbackController, :not_found)
  end

  # SPA fallback: serve index.html for any unmatched client-side route.
  scope "/", GrangeWeb do
    get("/*path", PageController, :index)
  end
end
