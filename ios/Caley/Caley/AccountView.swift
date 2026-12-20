import SwiftUI

struct AccountView: View {
    @Environment(AuthStore.self) private var auth
    @Environment(InvoiceStore.self) private var store
    @Environment(AppNavigation.self) private var navigation
    @Environment(AppLock.self) private var lock
    @Environment(\.horizontalSizeClass) private var sizeClass
    @Environment(\.openURL) private var openURL
    @State private var remindersOn = Reminders.isEnabled
    @State private var remindersRefused = false
    @State private var wrapUpsOn = Reminders.wrapUpsEnabled
    @State private var showingLegal = false
    /// Where a row's title starts, past its icon, so the hairline between rows lines up with it
    @ScaledMetric(relativeTo: .body) private var rowDividerInset: CGFloat = 50

    /// "1.0 (12)": the build is what tells two TestFlight installs of the same version apart
    private static var versionText: String {
        let info = Bundle.main.infoDictionary
        let version = info?["CFBundleShortVersionString"] as? String ?? "?"
        let build = info?["CFBundleVersion"] as? String ?? "?"
        return "\(version) (\(build))"
    }

    var body: some View {
        @Bindable var navigation = navigation
        NavigationStack(path: $navigation.accountPath) {
            ScrollView {
                VStack(alignment: .leading, spacing: 20) {
                    if sizeClass == .regular {
                        // The large title belongs to the navigation bar, at the screen's edge: on a wide
                        // screen it is drawn here instead, in line with the column
                        Text("Account")
                            .caleyFont(.title)
                            .foregroundStyle(.ink)
                            .accessibilityAddTraits(.isHeader)
                            .padding(.top, 8)
                    }

                    Surface {
                        if case .signedIn(let user) = auth.state, !user.email.isEmpty {
                            SurfaceSection {
                                VStack(alignment: .leading, spacing: 2) {
                                    if !user.name.isEmpty {
                                        Text(user.name).caleyFont(.heading).foregroundStyle(.ink)
                                    }
                                    Text(user.email).caleyFont(.label).foregroundStyle(.ink2)
                                }
                                .accessibilityElement(children: .combine)
                            }
                            SurfaceDivider()
                        }
                        NavigationLink { ProfileEditorView() } label: {
                            SurfaceRowLabel(title: "Your details", systemImage: "person.text.rectangle")
                        }
                        .buttonStyle(SurfaceRowButtonStyle())
                        SurfaceDivider(inset: rowDividerInset)
                        NavigationLink(value: AccountRoute.clients) {
                            SurfaceRowLabel(title: "Clients", systemImage: "person.2")
                        }
                        .buttonStyle(SurfaceRowButtonStyle())
                    }

                    VStack(alignment: .leading, spacing: 8) {
                        Surface { TaxYearExportRow() }
                        SurfaceFootnote("A spreadsheet of the year's sent, paid and overdue invoices, 6 April to 5 April.")
                    }

                    Surface {
                        ToggleSurfaceSection(
                            title: "Require \(lock.methodName)",
                            isOn: Binding(
                                get: { lock.enabled },
                                set: { on in
                                    if on { Task { _ = await lock.enable() } } else { lock.enabled = false }
                                }),
                            footnote: lock.available
                                ? "Locks Caley when you open it, and when you've been away for 30 seconds or more."
                                : "Set a passcode on this iPhone to use this.",
                            disabled: !lock.available)
                        SurfaceDivider()
                        ToggleSurfaceSection(
                            title: "Chase-up reminders",
                            isOn: Binding(
                                get: { remindersOn },
                                set: { on in
                                    Task {
                                        if on {
                                            remindersOn = await Reminders.enable()
                                            remindersRefused = !remindersOn
                                        } else {
                                            remindersOn = false
                                            await Reminders.disable()
                                        }
                                    }
                                }),
                            footnote: "A reminder 30 days after an invoice's date while it's still unpaid, then every Monday. Tap one to open the invoice.")
                        SurfaceDivider()
                        ToggleSurfaceSection(
                            title: "Finished job reminders",
                            isOn: Binding(
                                get: { wrapUpsOn },
                                set: { on in
                                    Task {
                                        if on {
                                            wrapUpsOn = await Reminders.enableWrapUps()
                                            remindersRefused = !wrapUpsOn
                                            if wrapUpsOn, let holds = try? await auth.api.holds() { Reminders.syncHolds(holds) }
                                        } else {
                                            wrapUpsOn = false
                                            await Reminders.disableWrapUps()
                                        }
                                    }
                                }),
                            footnote: "At 9am the day after a job in your Diary ends: a nudge to add overtime and expenses and send its invoice, or to settle a pencil that was never confirmed.")
                    }

                    VStack(alignment: .leading, spacing: 8) {
                        Surface {
                            Button { showingLegal = true } label: {
                                SurfaceRowLabel(title: "Privacy and terms", accessory: "arrow.up.forward")
                            }
                            .buttonStyle(SurfaceRowButtonStyle())
                            .accessibilityHint("Opens the privacy policy and terms")
                            SurfaceDivider(inset: 16)
                            infoRow("Version", Self.versionText)
                            #if DEBUG
                            // Which server a debug build is talking to (the simulator defaults to localhost); a
                            // release build only ever talks to caley.app, so there is nothing to show
                            SurfaceDivider(inset: 16)
                            infoRow("Server", Config.baseURL.host() ?? Config.baseURL.absoluteString)
                            #endif
                        }
                        SurfaceFootnote("The build number tells you which TestFlight build is on this device.")
                    }

                    Surface {
                        Button(role: .destructive) {
                            Task { await auth.signOut() }
                        } label: {
                            SurfaceRowLabel(title: "Sign out", tint: .destructive, accessory: nil)
                        }
                        .buttonStyle(SurfaceRowButtonStyle())
                        SurfaceDivider(inset: 16)
                        NavigationLink { DeleteAccountView() } label: {
                            SurfaceRowLabel(title: AccountDeletionCopy.title, tint: .destructive)
                        }
                        .buttonStyle(SurfaceRowButtonStyle())
                    }
                }
                .padding(.top, 8)
                .padding(.bottom, 24)
                .padding(.horizontal, sizeClass == .regular ? 0 : 16)
            }
            .readableScroll()
            .background(Color.canvas)
            .navigationTitle(sizeClass == .regular ? "" : "Account")
            .toolbarTitleDisplayMode(sizeClass == .regular ? .inline : .large)
            .alert("Notifications are off", isPresented: $remindersRefused) {
                Button("Open Settings") {
                    if let url = URL(string: UIApplication.openSettingsURLString) { openURL(url) }
                }
                Button("Not now", role: .cancel) {}
            } message: {
                Text("Allow notifications for Caley in Settings to get reminders.")
            }
            .legalPage(isPresented: $showingLegal)
            .navigationDestination(for: AccountRoute.self) { route in
                switch route {
                case .clients: ClientsView()
                }
            }
        }
    }

    /// A fact, not a control: its label and value side by side
    private func infoRow(_ label: String, _ value: String) -> some View {
        HStack(spacing: 12) {
            Text(label).caleyFont(.body).foregroundStyle(.ink)
            Spacer(minLength: 8)
            Text(value).caleyFont(.label).foregroundStyle(.ink2).monospacedDigit().multilineTextAlignment(.trailing)
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 10)
        .frame(minHeight: 52)
        .accessibilityElement(children: .combine)
    }
}