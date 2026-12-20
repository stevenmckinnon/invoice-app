import SwiftUI

@MainActor
@Observable
final class ClientStore {
    /// Spotlight follows every change: a load, a save, a delete, and sign-out's reset
    private(set) var clients: [Client] = [] {
        didSet { Spotlight.sync(clients) }
    }
    private(set) var currency = "GBP"
    private(set) var loaded = false
    var error: String?

    func reset() {
        clients = []
        loaded = false
        error = nil
    }

    func load(auth: AuthStore) async {
        do {
            async let fetched = auth.api.clients()
            async let profile = auth.api.profile()
            clients = try await fetched.sorted { $0.name.localizedCaseInsensitiveCompare($1.name) == .orderedAscending }
            if let p = try? await profile { currency = p.currency ?? currency }
            error = nil
            loaded = true
        } catch APIError.unauthorized {
            auth.sessionExpired()
        } catch {
            self.error = error.localizedDescription
        }
    }

    /// After a client is added from inside an editor: loads the list again and returns the new one, so
    /// the editor can select it. `known` is the list the editor was showing; a client missing from it
    /// with the name just saved is the one, else any client missing from it.
    func added(named name: String, known: Set<String>, auth: AuthStore) async -> Client? {
        await load(auth: auth)
        guard error == nil else { return nil }
        let new = clients.filter { !known.contains($0.id) }
        return new.first { $0.name == name } ?? new.first
    }

    func delete(_ client: Client, auth: AuthStore) async {
        do {
            try await auth.api.deleteClient(id: client.id)
            clients.removeAll { $0.id == client.id }
        } catch APIError.unauthorized {
            auth.sessionExpired()
        } catch {
            self.error = error.localizedDescription
        }
    }
}
