import CoreSpotlight
import SwiftUI
import TipKit

@main
struct CaleyApp: App {
    @State private var auth = AuthStore()
    @State private var store = InvoiceStore()
    @State private var clients = ClientStore()
    @State private var chat = ChatStore()
    @State private var lock = AppLock()
    @State private var navigation = AppNavigation()

    init() {
        Reminders.install()
        BackgroundRefresh.register()
        EditorTips.configure()
        Self.applyAppearance()
    }

    /// The design's typeface in the system bars, which SwiftUI can't style. Sizes follow Dynamic
    /// Type through `UIFontMetrics`, so the bars scale with the user's text size.
    private static func applyAppearance() {
        let title = UIFontMetrics(forTextStyle: .headline).scaledFont(for: CaleyFont.uiFont(size: 17, weight: .semibold))
        let large = UIFontMetrics(forTextStyle: .largeTitle).scaledFont(for: CaleyFont.uiFont(size: 32, weight: .semibold))
        let bar = UINavigationBar.appearance()
        bar.titleTextAttributes = [.font: title, .foregroundColor: Palette.ink]
        bar.largeTitleTextAttributes = [.font: large, .foregroundColor: Palette.ink]
        let tabItem = UITabBarItem.appearance()
        let tabFont = UIFontMetrics(forTextStyle: .caption2).scaledFont(for: CaleyFont.uiFont(size: 10, weight: .medium))
        tabItem.setTitleTextAttributes([.font: tabFont], for: .normal)
    }

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(auth)
                .environment(store)
                .environment(clients)
                .environment(chat)
                .environment(lock)
                .environment(navigation)
                .tint(.brand)
                // Text no screen has styled yet reads in the design's typeface
                .font(.caley(.body))
                // caley:// links, and caley.app links iOS hands over (universal links)
                .onOpenURL { url in Task { await open(url) } }
                // A tapped Spotlight result
                .onContinueUserActivity(CSSearchableItemActionType) { activity in
                    guard let id = activity.userInfo?[CSSearchableItemActivityIdentifier] as? String,
                          let url = SpotlightPlanner.link(forIdentifier: id) else { return }
                    Task { await open(url) }
                }
                .task {
                    // Links from Siri, Shortcuts and the Action button arrive through here
                    LinkBridge.shared.attach { url in Task { await open(url) } }
                    await auth.restore()
                }
        }
    }
}

extension CaleyApp {
    /// Opens a link once the saved login has been checked: on a cold launch the link arrives
    /// before the app knows whether you are signed in, and dropping it then would lose it.
    fileprivate func open(_ url: URL) async {
        for _ in 0..<50 where auth.isLaunching { try? await Task.sleep(for: .milliseconds(100)) }
        if auth.isSignedIn { navigation.handle(url) }
    }
}

struct RootView: View {
    @Environment(AuthStore.self) private var auth
    @Environment(InvoiceStore.self) private var store
    @Environment(ClientStore.self) private var clients
    @Environment(ChatStore.self) private var chat
    @Environment(AppNavigation.self) private var navigation
    @Environment(AppLock.self) private var lock
    @Environment(\.scenePhase) private var scenePhase
    @State private var cover = LockCover()

    var body: some View {
        content
            .animation(.easeOut(duration: 0.25), value: phase)
            .overlay {
                // `cover` hides sheets too; this hides the app from the first frame, before its window is up
                if lock.covers(signedIn: auth.isSignedIn, phase: scenePhase) {
                    LockView(phase: scenePhase).transition(.opacity)
                }
            }
            .animation(.easeOut(duration: 0.2), value: lock.locked)
            .onChange(of: scenePhase) { _, phase in
                lock.scenePhaseChanged(phase)
                updateCover(phase)
                if phase == .background { BackgroundRefresh.schedule() }
            }
            .onChange(of: lock.locked) { _, _ in updateCover(scenePhase) }
            .onAppear { updateCover(scenePhase) }
            // Whatever the reason for signing out (button, expired session), drop the cached invoices
            .onChange(of: auth.isSignedIn) { _, signedIn in
                if !signedIn {
                    store.reset()
                    clients.reset()
                    chat.reset()
                    DiskCache.clear()
                    navigation.tab = .dashboard
                    navigation.invoiceFilter = nil
                    navigation.invoicesPath = []
                    navigation.pendingInvoiceID = nil
                    navigation.pendingNewInvoice = false
                    navigation.pendingDiary = false
                    lock.signedOut()
                    navigation.accountPath = []
                }
                updateCover(scenePhase)
            }
    }

    private func updateCover(_ phase: ScenePhase) {
        cover.update(lock: lock, signedIn: auth.isSignedIn, phase: phase)
    }

    private var phase: Int {
        switch auth.state {
        case .launching: 0
        case .signedOut: 1
        case .signedIn: 2
        }
    }

    @ViewBuilder
    private var content: some View {
        switch auth.state {
        case .launching:
            LaunchView().transition(.opacity)
        case .signedOut:
            SignInView().transition(.opacity)
        case .signedIn:
            MainTabView().transition(.opacity)
        }
    }
}

/// Matches the system launch screen (same colour, same mark, same size and place) so starting the
/// app reads as one continuous screen while the saved login is checked, then fades into the app.
struct LaunchView: View {
    var body: some View {
        Image("LaunchMark")
            .resizable()
            .scaledToFit()
            .frame(width: 96, height: 96)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .background(Color("LaunchBackground").ignoresSafeArea())
            .accessibilityLabel("Caley")
            .accessibilityAddTraits(.updatesFrequently)
    }
}

struct MainTabView: View {
    @Environment(AppNavigation.self) private var navigation
    @Environment(AuthStore.self) private var auth
    @Environment(InvoiceStore.self) private var invoices
    @Environment(ClientStore.self) private var clients
    private var connectivity: Connectivity { .shared }

    var body: some View {
        @Bindable var navigation = navigation
        TabView(selection: $navigation.tab) {
            DashboardView()
                .reclaimTrailingStrip()
                .tabItem { Label("Dashboard", systemImage: "chart.bar") }
                .tag(AppTab.dashboard)
            InvoiceListView()
                .reclaimTrailingStrip()
                .tabItem { Label("Invoices", systemImage: "doc.text") }
                .tag(AppTab.invoices)
            ChatView()
                .reclaimTrailingStrip()
                .tabItem { Label("Assistant", systemImage: "sparkles") }
                .tag(AppTab.assistant)
            AccountView()
                .reclaimTrailingStrip()
                .tabItem { Label("Account", systemImage: "person.crop.circle") }
                .tag(AppTab.account)
        }
        .offlineBanner(savedAt: connectivity.servedFromCacheAt, retry: refresh)
        // The moment the network is back, replace what's saved with what's live
        .onChange(of: connectivity.pathOnline) { _, online in
            if online, connectivity.showingSavedCopy { refresh() }
        }
    }
}

extension MainTabView {
    fileprivate func refresh() {
        Task {
            await invoices.load(auth: auth)
            await clients.load(auth: auth)
        }
    }
}

/// Shown while the screens are on saved copies. Tapping it tries again.
private struct OfflineLabel: View {
    let savedAt: Date
    let retry: () -> Void

    var body: some View {
        Button(action: retry) {
            HStack(spacing: 8) {
                Image(systemName: "wifi.slash").accessibilityHidden(true)
                Text("Offline. Showing data saved ") + Text(savedAt, format: .relative(presentation: .named))
            }
            .font(.footnote.weight(.medium))
            .multilineTextAlignment(.center)
            .minimumScaleFactor(0.8)
            .frame(maxWidth: .infinity)
        }
        .buttonStyle(PressableStyle())
        .accessibilityHint("Tries to reconnect")
    }
}

private extension View {
    /// Above the tab bar: the system's own slot for it on iOS 26.1, an inset capsule before that
    @ViewBuilder
    func offlineBanner(savedAt: Date?, retry: @escaping () -> Void) -> some View {
        if #available(iOS 26.1, *) {
            tabViewBottomAccessory(isEnabled: savedAt != nil) {
                if let savedAt { OfflineLabel(savedAt: savedAt, retry: retry) }
            }
        } else {
            safeAreaInset(edge: .bottom, spacing: 0) {
                if let savedAt {
                    OfflineLabel(savedAt: savedAt, retry: retry)
                        .padding(.horizontal, 14)
                        .padding(.vertical, 8)
                        .background(.regularMaterial, in: Capsule())
                        .padding(.bottom, 6)
                }
            }
        }
    }
}
