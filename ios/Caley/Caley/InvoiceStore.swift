import SwiftUI

@MainActor
@Observable
final class InvoiceStore {
    private(set) var invoices: [InvoiceListItem] = []
    private(set) var loaded = false
    var error: String?
    /// A refresh that failed once the list was already showing. The old list stays on screen, and
    /// the screens say it may be out of date.
    var refreshError: String?
    private var prefetching: Task<Void, Never>?

    /// Forget everything: on sign-out the next person to sign in must not see this one's invoices
    func reset() {
        WidgetSync.clear()
        Reminders.clear()
        Spotlight.clear()
        prefetching?.cancel()
        invoices = []
        loaded = false
        error = nil
        refreshError = nil
    }

    func load(auth: AuthStore) async {
        do {
            invoices = try await auth.api.invoices()
            error = nil
            refreshError = nil
            loaded = true
            // Only a live answer goes to the widgets: a saved copy would just show them old numbers again
            if !Connectivity.shared.showingSavedCopy {
                WidgetSync.publish(invoices)
                Reminders.sync(invoices)
                Spotlight.sync(invoices)
                // The finished-job reminders need the Diary, which no other screen may have opened
                if Reminders.wrapUpsEnabled {
                    let api = auth.api
                    Task { if let holds = try? await api.holds() { Reminders.syncHolds(holds) } }
                }
            }
            // Only from a live answer: a saved list would just re-fetch what is already saved
            if !Connectivity.shared.showingSavedCopy { prefetchRecent(auth: auth) }
        } catch APIError.unauthorized {
            auth.sessionExpired()
        } catch {
            if loaded {
                // A refresh cut short (the screen went away mid-pull) didn't fail
                if case APIError.network(let underlying) = error, (underlying as? URLError)?.code == .cancelled { return }
                refreshError = error.localizedDescription
            } else {
                self.error = error.localizedDescription
            }
        }
    }

    /// Opens the latest few invoices in the background, so they are saved for a place with no signal
    private func prefetchRecent(auth: AuthStore) {
        prefetching?.cancel()
        let ids = invoices.sorted { ($0.date ?? .distantPast) > ($1.date ?? .distantPast) }.prefix(8).map(\.id)
        let api = auth.api
        prefetching = Task(priority: .utility) {
            for id in ids {
                if Task.isCancelled { return }
                _ = try? await api.invoice(id: id)
            }
        }
    }

    /// Deletes on the server first, then drops the row: unlike a status change there is nothing to roll back to
    func delete(id: String, auth: AuthStore) async -> Bool {
        do {
            try await auth.api.deleteInvoice(id: id)
            invoices.removeAll { $0.id == id }
            WidgetSync.publish(invoices)
            Reminders.sync(invoices)
            Spotlight.sync(invoices)
            Haptics.success()
            return true
        } catch {
            Haptics.failure()
            if case APIError.unauthorized = error { auth.sessionExpired() }
            self.error = error.localizedDescription
            return false
        }
    }

    /// Optimistic: the list and dashboard move at once, and roll back if the server refuses.
    func setStatus(_ status: InvoiceStatus, for id: String, auth: AuthStore) async -> Bool {
        let api = auth.api
        return await setStatus(status, for: id,
                               send: { try await api.setStatus($0, id: $1) },
                               reload: { [weak self] in await self?.load(auth: auth) },
                               unauthorized: { auth.sessionExpired() })
    }

    /// The status change itself, with the network passed in so it can be tested. The row is looked
    /// up by id on each side of the request, never by an index kept across it: a refresh or sign-out
    /// can replace the list while the request is out.
    func setStatus(_ status: InvoiceStatus, for id: String,
                   send: (InvoiceStatus, String) async throws -> Void,
                   reload: () async -> Void,
                   unauthorized: () -> Void) async -> Bool {
        // Opened from a widget or a notification before the list loaded: there is nothing to move
        // at once, so change it on the server and bring the list in after
        guard let row = invoices.first(where: { $0.id == id }) else {
            do {
                try await send(status, id)
                Haptics.success()
                await reload()
                return true
            } catch {
                fail(error, unauthorized: unauthorized)
                return false
            }
        }
        let previous = row.status
        let previousPaidAt = row.paidAt
        update(id) { invoice in
            invoice.status = status
            // The server's rule (`paidAtAfter`): becoming paid stamps the date, going back to sent or
            // overdue clears it, and voiding keeps it. The next load brings the server's own value.
            if status != previous {
                if status == .paid {
                    invoice.paidAt = ISO8601DateFormatter().string(from: .now)
                } else if previous == .paid && status != .void {
                    invoice.paidAt = nil
                }
            }
        }
        do {
            try await send(status, id)
            publish()
            Haptics.success()
            return true
        } catch {
            // Only if the row is still there and still shows this change: a reload meanwhile has
            // brought the server's own value, which is better than the one from before
            update(id) { invoice in
                guard invoice.status == status else { return }
                invoice.status = previous
                invoice.paidAt = previousPaidAt
            }
            fail(error, unauthorized: unauthorized)
            return false
        }
    }

    /// Replaces the whole list, as a load does. Tests use it to stand in for one.
    func replaceInvoices(_ list: [InvoiceListItem]) {
        invoices = list
    }

    private func update(_ id: String, _ change: (inout InvoiceListItem) -> Void) {
        guard let index = invoices.firstIndex(where: { $0.id == id }) else { return }
        change(&invoices[index])
    }

    private func publish() {
        WidgetSync.publish(invoices)
        Reminders.sync(invoices)
        Spotlight.sync(invoices)
    }

    private func fail(_ error: Error, unauthorized: () -> Void) {
        Haptics.failure()
        if case APIError.unauthorized = error { unauthorized() }
        self.error = error.localizedDescription
    }
}
