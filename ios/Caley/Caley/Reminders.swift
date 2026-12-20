import SwiftUI
import UserNotifications
import BackgroundTasks

/// One local notification the app wants scheduled
struct PlannedReminder: Equatable {
    let id: String
    /// The `caley://` link a tap opens
    let link: String
    let fireAt: Date
    let title: String
    let body: String
}

/// Decides which chase-up reminders exist. A sent invoice gets one `firstAfterDays` after its date,
/// then one a week for a few weeks; an overdue one (or a sent one already past that point) gets the
/// weekly nudge on Mondays. Everything is at 9am. It only plans: `Reminders` schedules them.
enum ReminderPlanner {
    static let firstAfterDays = 30
    static let weeklyCount = 4
    static let hour = 9
    /// iOS keeps at most 64 pending notifications; the nearest ones are the useful ones
    static let limit = 60

    static func plan(_ invoices: [InvoiceListItem], now: Date = .now, hideAmounts: Bool, calendar: Calendar = .current) -> [PlannedReminder] {
        var planned: [PlannedReminder] = []
        for invoice in invoices where invoice.status == .sent || invoice.status == .overdue {
            guard let sentDay = localDay(invoice.invoiceDate, calendar) else { continue }
            let firstDay = calendar.date(byAdding: .day, value: firstAfterDays, to: sentDay)
            let first = firstDay.flatMap { calendar.date(bySettingHour: hour, minute: 0, second: 0, of: $0) }

            var times: [Date] = []
            if invoice.status == .sent, let first, first > now {
                times = (0..<weeklyCount).compactMap { calendar.date(byAdding: .day, value: 7 * $0, to: first) }
            } else if let monday = calendar.nextDate(
                after: now, matching: DateComponents(hour: hour, minute: 0, weekday: 2), matchingPolicy: .nextTime) {
                times = (0..<weeklyCount - 1).compactMap { calendar.date(byAdding: .day, value: 7 * $0, to: monday) }
            }
            for (index, time) in times.enumerated() where time > now {
                let age = calendar.dateComponents([.day], from: sentDay, to: calendar.startOfDay(for: time)).day ?? firstAfterDays
                let who = invoice.clientName ?? invoice.showName
                let amount = hideAmounts ? nil : invoice.totalAmount.money(invoice.currencyCode)
                planned.append(PlannedReminder(
                    id: "chase-\(invoice.id)-\(index)",
                    link: "caley://invoice/\(invoice.id)",
                    fireAt: time,
                    title: "\(invoice.invoiceNumber) · \(who)",
                    body: amount.map { "\($0) has been outstanding for \(age) days." } ?? "Still outstanding after \(age) days."))
            }
        }
        return Array(planned.sorted { $0.fireAt < $1.fireAt }.prefix(limit))
    }

    /// An invoice date is a calendar date; read it as that same date on the phone's calendar
    fileprivate static func localDay(_ iso: String, _ calendar: Calendar) -> Date? {
        guard let date = DateOnly.parse(iso) else { return nil }
        let c = DateOnly.calendar.dateComponents([.year, .month, .day], from: date)
        return calendar.date(from: c)
    }
}

/// Decides the finished-job reminders: at 9am the day after a job's last date, a confirmed job whose
/// invoice is still a draft asks for its overtime and expenses, and a pencil that was never confirmed
/// asks to be settled. They are planned ahead, so they fire without the app being opened. One that is
/// already late (the job ended before the phone knew) nudges once on the next Monday instead, and
/// again each week while it stays unsettled, since the plan is rebuilt on every load. Sending the
/// invoice, or releasing the pencil, ends it. No amounts, so the Face ID lock changes nothing here.
enum WrapUpPlanner {
    static func plan(_ holds: [Hold], invoices: [InvoiceListItem], now: Date = .now, calendar: Calendar = .current) -> [PlannedReminder] {
        // The invoice list is fresher than the hold's own copy after a status change in the app
        let statuses = Dictionary(invoices.map { ($0.id, $0.status) }, uniquingKeysWith: { first, _ in first })
        var planned: [PlannedReminder] = []
        for hold in holds {
            let status = hold.invoiceId.flatMap { statuses[$0] } ?? hold.invoice?.status
            guard let need = HoldRules.needs(hold, invoiceStatus: status),
                  let last = hold.dates.max(), let lastDay = ReminderPlanner.localDay(last, calendar),
                  let dayAfter = calendar.date(byAdding: .day, value: 1, to: lastDay),
                  let onTime = calendar.date(bySettingHour: ReminderPlanner.hour, minute: 0, second: 0, of: dayAfter)
            else { continue }

            let late = onTime <= now
            let monday = calendar.nextDate(
                after: now, matching: DateComponents(hour: ReminderPlanner.hour, minute: 0, weekday: 2), matchingPolicy: .nextTime)
            guard let fireAt = late ? monday : onTime else { continue }

            let when = HoldRules.rangeLabel(hold.dates, currentYear: calendar.component(.year, from: fireAt))
            let body: String
            let link: String
            switch need {
            case .finishedUnsent:
                let number = hold.invoice?.invoiceNumber ?? "the invoice"
                body = late
                    ? "Finished \(when), and \(number) is still a draft."
                    : "Finished yesterday. Add any overtime or expenses, then send \(number)."
                link = "caley://invoice/\(hold.invoiceId ?? "")"
            case .passedUnconfirmed:
                body = "Pencilled for \(when) and never confirmed. If it happened, invoice it; if not, release the dates."
                link = "caley://diary"
            }
            planned.append(PlannedReminder(
                id: "wrapup-\(hold.id)", link: link, fireAt: fireAt,
                title: "\(hold.showName) · \(hold.client.name)", body: body))
        }
        return planned.sorted { $0.fireAt < $1.fireAt }
    }
}

/// Schedules the planned reminders as local notifications. They are rebuilt whenever the invoices
/// load or change, so a paid invoice stops nagging the next time the app runs. Nothing is sent to a
/// server: the phone holds them, which is also why a change made on the web only reaches them once
/// the app is next opened.
@MainActor
enum Reminders {
    private static let key = "remindersEnabled"
    private static let wrapUpKey = "wrapUpRemindersEnabled"
    private static let prefixes = ["chase-", "wrapup-"]
    private static var latest: [InvoiceListItem] = []
    private static var latestHolds: [Hold] = []

    /// Chase-up reminders for unpaid invoices
    static var isEnabled: Bool { UserDefaults.standard.bool(forKey: key) }
    /// Finished-job reminders, from the Diary
    static var wrapUpsEnabled: Bool { UserDefaults.standard.bool(forKey: wrapUpKey) }
    static var anyEnabled: Bool { isEnabled || wrapUpsEnabled }

    /// Call at launch so a tap on a notification is routed even on a cold start
    static func install() {
        UNUserNotificationCenter.current().delegate = NotificationRouter.shared
    }

    /// Asks for permission the first time; false when refused (the system won't ask again)
    static func enable() async -> Bool {
        let granted = await Self.authorize()
        UserDefaults.standard.set(granted, forKey: key)
        if granted {
            await rebuild()
            BackgroundRefresh.schedule()
        }
        return granted
    }

    static func disable() async {
        UserDefaults.standard.set(false, forKey: key)
        if !anyEnabled { BackgroundRefresh.cancel() }
        await rebuild()
    }

    /// The same pair for the finished-job reminders. The caller hands over the Diary afterwards
    /// (`syncHolds`), since nothing else has loaded it yet.
    static func enableWrapUps() async -> Bool {
        let granted = await Self.authorize()
        UserDefaults.standard.set(granted, forKey: wrapUpKey)
        if granted {
            await rebuild()
            BackgroundRefresh.schedule()
        }
        return granted
    }

    static func disableWrapUps() async {
        UserDefaults.standard.set(false, forKey: wrapUpKey)
        if !anyEnabled { BackgroundRefresh.cancel() }
        await rebuild()
    }

    /// The Diary changed (a load, a pencil, a release, a job confirmed)
    static func syncHolds(_ holds: [Hold]) {
        Task { await applyHolds(holds) }
    }

    static func applyHolds(_ holds: [Hold]) async {
        latestHolds = holds
        await rebuild()
    }

    /// The invoices changed (a load, a status change, a delete)
    static func sync(_ invoices: [InvoiceListItem]) {
        Task { await apply(invoices) }
    }

    /// The same, for a caller that has to wait for the reminders to be in place (the background refresh)
    static func apply(_ invoices: [InvoiceListItem]) async {
        latest = invoices
        await rebuild()
    }

    /// The Face ID lock changed, so what the text may say changed with it
    static func refresh() { Task { await rebuild() } }

    /// Signing out: the next person must not get this one's reminders
    static func clear() {
        latest = []
        latestHolds = []
        BackgroundRefresh.cancel()
        Task { await removeOurs() }
    }

    private static func rebuild() async {
        await removeOurs()
        guard anyEnabled, await Self.allowed() else { return }
        // Finished jobs first: there are few of them, and the cap must not push them out
        let wrapUps = wrapUpsEnabled ? WrapUpPlanner.plan(latestHolds, invoices: latest) : []
        let chases = isEnabled ? ReminderPlanner.plan(latest, hideAmounts: SharedStore.hideAmounts) : []
        for reminder in (wrapUps + chases).prefix(ReminderPlanner.limit) {
            let content = UNMutableNotificationContent()
            content.title = reminder.title
            content.body = reminder.body
            content.sound = .default
            content.userInfo = ["url": reminder.link]
            let parts = Calendar.current.dateComponents([.year, .month, .day, .hour, .minute], from: reminder.fireAt)
            let trigger = UNCalendarNotificationTrigger(dateMatching: parts, repeats: false)
            await add(UNNotificationRequest(identifier: reminder.id, content: content, trigger: trigger))
        }
    }

    private static func removeOurs() async {
        let center = UNUserNotificationCenter.current()
        let ids = await Self.pendingIDs().filter { id in prefixes.contains { id.hasPrefix($0) } }
        center.removePendingNotificationRequests(withIdentifiers: ids)
    }

    // The completion-handler forms, wrapped by hand, as in `AppLock`: the `async` overloads can report
    // "unsafeForcedSync" when awaited from a main-actor type.
    private nonisolated static func authorize() async -> Bool {
        await withCheckedContinuation { continuation in
            UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound]) { granted, _ in
                continuation.resume(returning: granted)
            }
        }
    }

    private nonisolated static func allowed() async -> Bool {
        await withCheckedContinuation { continuation in
            UNUserNotificationCenter.current().getNotificationSettings { settings in
                let ok = settings.authorizationStatus == .authorized || settings.authorizationStatus == .provisional
                continuation.resume(returning: ok)
            }
        }
    }

    /// The `async` form, called off the main actor for the same reason
    private nonisolated static func add(_ request: UNNotificationRequest) async {
        try? await UNUserNotificationCenter.current().add(request)
    }

    private nonisolated static func pendingIDs() async -> [String] {
        await withCheckedContinuation { continuation in
            UNUserNotificationCenter.current().getPendingNotificationRequests { requests in
                continuation.resume(returning: requests.map(\.identifier))
            }
        }
    }
}

/// Shows reminders while the app is open, and opens the invoice (or the Diary) when one is tapped
final class NotificationRouter: NSObject, UNUserNotificationCenterDelegate {
    static let shared = NotificationRouter()

    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification,
                                withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void) {
        completionHandler([.banner, .sound])
    }

    func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse,
                                withCompletionHandler completionHandler: @escaping () -> Void) {
        let link = (response.notification.request.content.userInfo["url"] as? String).flatMap(URL.init(string:))
        completionHandler()
        if let link { Task { @MainActor in LinkBridge.shared.deliver(link) } }
    }
}

/// Lets iOS wake the app now and then to fetch the invoices, so a reminder stops once an invoice is
/// paid somewhere else (the website) without you opening Caley. iOS decides when, and how often:
/// it is a hint (`earliestBeginDate`), more regular the more you use the app, and never promised.
enum BackgroundRefresh {
    static let identifier = "com.stevemckinnon.caley.refresh"
    private static let gap: TimeInterval = 6 * 3600

    /// Must run before the app finishes launching
    static func register() {
        BGTaskScheduler.shared.register(forTaskWithIdentifier: identifier, using: nil) { task in
            guard let task = task as? BGAppRefreshTask else { return }
            run(task)
        }
    }

    @MainActor
    static func schedule() {
        guard Reminders.anyEnabled else { return }
        let request = BGAppRefreshTaskRequest(identifier: identifier)
        request.earliestBeginDate = Date(timeIntervalSinceNow: gap)
        try? BGTaskScheduler.shared.submit(request)
    }

    static func cancel() {
        BGTaskScheduler.shared.cancel(taskRequestWithIdentifier: identifier)
    }

    private static func run(_ task: BGAppRefreshTask) {
        let work = Task { @MainActor in
            schedule()
            var ok = true
            if Reminders.anyEnabled, let token = Keychain.read() {
                switch await InvoiceFetcher.fetch(token: token) {
                case .success(let invoices):
                    // The Diary too, so a job confirmed or released elsewhere stops its reminder
                    if Reminders.wrapUpsEnabled, let holds = await InvoiceFetcher.holds(token: token) {
                        await Reminders.applyHolds(holds)
                    }
                    await Reminders.apply(invoices)
                    WidgetSync.publish(invoices)
                case .signedOut: break
                case .failed: ok = false
                }
            }
            task.setTaskCompleted(success: ok)
        }
        task.expirationHandler = { work.cancel() }
    }
}
