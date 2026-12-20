import Foundation

/// Prisma serialises `Decimal` columns as strings; plain numbers can show up too.
struct Amount: Decodable, Hashable {
    let value: Decimal

    init(_ value: Decimal) { self.value = value }

    init(from decoder: Decoder) throws {
        let c = try decoder.singleValueContainer()
        if let s = try? c.decode(String.self), let d = Decimal(string: s, locale: Locale(identifier: "en_US_POSIX")) {
            value = d
        } else if let d = try? c.decode(Double.self) {
            value = Decimal(d)
        } else {
            throw DecodingError.dataCorruptedError(in: c, debugDescription: "Not an amount")
        }
    }

    var double: Double { NSDecimalNumber(decimal: value).doubleValue }
}

enum InvoiceStatus: RawRepresentable, Hashable, Codable, CaseIterable, Identifiable {
    case draft, sent, paid, overdue, void
    /// A status this build doesn't know, kept as the server sent it. One new value would otherwise
    /// fail the whole list (and the dashboard and widgets with it). It counts like void for money
    /// and offers no changes.
    case unknown(String)

    /// The statuses this build knows; what the filter and the dashboard list
    static let allCases: [InvoiceStatus] = [.draft, .sent, .paid, .overdue, .void]

    /// Only a known value: a link's `?filter=` must not invent a status
    init?(rawValue: String) {
        guard let known = Self.allCases.first(where: { $0.rawValue == rawValue }) else { return nil }
        self = known
    }

    var rawValue: String {
        switch self {
        case .draft: "draft"
        case .sent: "sent"
        case .paid: "paid"
        case .overdue: "overdue"
        case .void: "void"
        case .unknown(let raw): raw
        }
    }

    init(from decoder: Decoder) throws {
        let raw = try decoder.singleValueContainer().decode(String.self)
        self = InvoiceStatus(rawValue: raw) ?? .unknown(raw)
    }

    func encode(to encoder: Encoder) throws {
        var c = encoder.singleValueContainer()
        try c.encode(rawValue)
    }

    var id: String { rawValue }
    var label: String { rawValue.capitalized }

    var isUnknown: Bool {
        if case .unknown = self { return true }
        return false
    }

    /// Whether the invoice's amount counts towards any total. A voided invoice was replaced, and an
    /// unknown status can't be trusted to mean money owed or paid.
    var countsAsMoney: Bool { self != .void && !isUnknown }

    /// What the status menu offers: voiding is its own action, void stays void, and paid can't
    /// go back to draft. The same rule as `canChangeStatus` in `src/lib/invoice-lifecycle.ts`.
    var choices: [InvoiceStatus] {
        switch self {
        case .void: [.void]
        case .paid: [.sent, .paid, .overdue]
        case .unknown: []
        default: [.draft, .sent, .paid, .overdue]
        }
    }
}

/// Another invoice this one is linked to by a correction.
struct LinkedInvoice: Decodable, Hashable, Identifiable {
    let id: String
    let invoiceNumber: String
    let status: InvoiceStatus?
}

/// A row from `GET /api/invoices`.
struct InvoiceListItem: Decodable, Identifiable, Hashable {
    let id: String
    let invoiceNumber: String
    let invoiceDate: String
    let showName: String
    let clientName: String?
    let totalAmount: Amount
    let currency: String?
    var status: InvoiceStatus
    /// When it was marked paid (an ISO timestamp); nil if it isn't, or was paid before the server
    /// recorded paid dates. Missing from older cached responses, which decode as nil too.
    var paidAt: String?
    /// The job's dated days, in date order, for the day marks and the dashboard's schedule. Empty
    /// for count-based invoices; nil in responses from before the server sent them (older cached
    /// lists), which must still decode. Display only: money comes from `totalAmount`.
    var days: [InvoiceDay]?

    var currencyCode: String { currency ?? "GBP" }
    var date: Date? { DateOnly.parse(invoiceDate) }
    var paidDate: Date? { paidAt.flatMap(InvoiceListItem.parseTimestamp) }

    static func parseTimestamp(_ s: String) -> Date? {
        let f = ISO8601DateFormatter()
        f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        return f.date(from: s) ?? ISO8601DateFormatter().date(from: s)
    }
}

struct LineItem: Decodable, Hashable {
    let description: String
    let quantity: Int
    let unitPrice: Amount
    let cost: Amount
}

struct OvertimeEntry: Decodable, Hashable {
    let date: String
    let hours: Amount
    let rateType: String
}

struct InvoiceDay: Decodable, Identifiable, Hashable {
    let id: String
    let date: String
    let type: String
    let alsoTravel: String?
    let direction: String?
    let overtimeHours: Amount?
}

extension InvoiceDay {
    private enum CodingKeys: String, CodingKey { case id, date, type, alsoTravel, direction, overtimeHours }

    /// The invoice list sends days without an id; a date is unique within one invoice, so it stands in
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        date = try c.decode(String.self, forKey: .date)
        id = try c.decodeIfPresent(String.self, forKey: .id) ?? date
        type = try c.decode(String.self, forKey: .type)
        alsoTravel = try c.decodeIfPresent(String.self, forKey: .alsoTravel)
        direction = try c.decodeIfPresent(String.self, forKey: .direction)
        overtimeHours = try c.decodeIfPresent(Amount.self, forKey: .overtimeHours)
    }
}

/// `GET /api/invoices/[id]`.
struct InvoiceDetail: Decodable, Identifiable {
    let id: String
    let clientId: String?
    /// The terms the invoice was priced under; null on invoices made before days existed
    let terms: Terms?
    let addressLine1: String
    let addressLine2: String?
    let city: String
    let state: String?
    let postalCode: String
    let country: String
    let bankAddress: String?
    let dateOfBirth: String?
    let clientState: String?
    let invoiceNumber: String
    let invoiceDate: String
    let showName: String
    let fullName: String
    let email: String
    let clientName: String?
    let clientAddress1: String?
    let clientAddress2: String?
    let clientCity: String?
    let clientPostalCode: String?
    let clientCountry: String?
    let attentionTo: String?
    let iban: String
    let swiftBic: String
    let accountNumber: String?
    let sortCode: String?
    let currency: String?
    let totalAmount: Amount
    var status: InvoiceStatus
    let notes: String?
    let items: [LineItem]
    let overtimeEntries: [OvertimeEntry]
    let customExpenseEntries: [LineItem]
    let days: [InvoiceDay]
    /// The invoice this one replaces
    let corrects: LinkedInvoice?
    /// The invoices that replaced this one, newest first
    let corrections: [LinkedInvoice]?

    var currencyCode: String { currency ?? "GBP" }
    var date: Date? { DateOnly.parse(invoiceDate) }
    /// Only drafts built from days can be edited. Once an invoice has gone out its billing is locked,
    /// and invoices made before days existed are locked for life.
    var isEditable: Bool { terms != nil && status == .draft }
    /// The correction still standing, if there is one
    var replacement: LinkedInvoice? { corrections?.first { $0.status != .void } }
    var canCorrect: Bool { status != .draft && !status.isUnknown && replacement == nil }
}

struct Session: Decodable {
    let user: SessionUser
}

struct SessionUser: Decodable {
    let name: String
    let email: String
}


// MARK: Billing terms

struct Terms: Decodable, Hashable {
    struct PerDiem: Decodable, Hashable { let work: Double; let travel: Double }
    struct OvertimeTier: Decodable, Hashable { let tierHours: Double; let firstRate: String; let afterRate: String }
    struct TravelWork: Decodable, Hashable { let bill: String; let perDiem: String }

    let dayRate: Double
    let perDiem: PerDiem
    let overtimeTier: OvertimeTier?
    let travelWork: TravelWork

    /// One line describing how the invoice is priced, shown under the client
    func ruleLine(_ currency: String) -> String {
        func money(_ n: Double) -> String { Decimal(n).money(currency) }
        let tier = overtimeTier.map { "\($0.afterRate.replacingOccurrences(of: "x", with: "×")) after \(Int($0.tierHours))h overtime" }
            ?? "overtime at 1.5×"
        let bill = travelWork.bill == "both" ? "both" : "a \(travelWork.bill) day"
        return [
            "\(money(dayRate)) a day",
            "per diems \(money(perDiem.travel)) travel, \(money(perDiem.work)) work",
            tier,
            "travel + work days bill as \(bill), \(travelWork.perDiem) per diem",
        ].joined(separator: " · ")
    }
}

// MARK: Clients and profile

struct Client: Decodable, Identifiable, Hashable {
    let id: String
    let name: String
    let addressLine1: String?
    let addressLine2: String?
    let city: String?
    let state: String?
    let postalCode: String?
    let country: String?
    let attentionTo: String?
    let dayRate: Amount?
    let perDiemWork: Amount?
    let perDiemTravel: Amount?
    let overtimeTierHours: Amount?
    let overtimeFirstRate: String?
    let overtimeAfterRate: String?
    let travelWorkBill: String?
    let travelWorkPerDiem: String?

    /// A client prices days only once it has a day rate
    var canBill: Bool { (dayRate?.double ?? 0) > 0 }
}

struct Profile: Decodable {
    let firstName: String?
    let lastName: String?
    let fullName: String?
    let email: String
    let addressLine1: String?
    let addressLine2: String?
    let city: String?
    let state: String?
    let postalCode: String?
    let country: String?
    let dateOfBirth: String?
    let iban: String?
    let swiftBic: String?
    let accountNumber: String?
    let sortCode: String?
    let bankAddress: String?
    let currency: String?

    var displayName: String {
        if let fullName, !fullName.isEmpty { return fullName }
        return [firstName, lastName].compactMap { $0 }.joined(separator: " ").trimmingCharacters(in: .whitespaces)
    }
}

// MARK: Editing

/// A day as the API takes it. `type` is work | travel | dark.
struct BillableDay: Codable, Hashable {
    let date: String
    let type: String
    var alsoTravel: String?
    var direction: String?
    var overtimeHours: Double?
}

struct ExpensePayload: Codable, Hashable {
    let description: String
    let quantity: Int
    let unitPrice: Double
}

struct PreviewRequest: Encodable {
    let clientId: String
    let invoiceId: String?
    let days: [BillableDay]
    let expenses: [ExpensePayload]
}

/// What the server prices a set of days at; the editor shows it and never re-bills.
struct PreviewResult: Decodable {
    let items: [LineItem]
    let overtimeEntries: [OvertimeEntry]
    let customExpenseEntries: [LineItem]
    let totalAmount: Amount
    let terms: Terms
}

struct InvoicePayload: Encodable {
    struct Expense: Encodable {
        let id: String
        let description: String
        let quantity: Int
        let unitPrice: Double
        let cost: Double
    }

    let invoiceNumber: String
    let invoiceDate: String
    let showName: String
    let fullName: String
    let email: String
    let addressLine1: String
    let addressLine2: String?
    let city: String
    let state: String?
    let postalCode: String
    let country: String
    let iban: String
    let swiftBic: String
    let accountNumber: String?
    let sortCode: String?
    let bankAddress: String?
    let dateOfBirth: String?
    let currency: String
    let clientId: String
    let clientName: String?
    let clientAddress1: String?
    let clientAddress2: String?
    let clientCity: String?
    let clientState: String?
    let clientPostalCode: String?
    let clientCountry: String?
    let attentionTo: String?
    let notes: String?
    let status: InvoiceStatus
    let days: [BillableDay]
    let customExpenseEntries: [Expense]
    /// The issued invoice this one replaces; creating it voids that one
    var correctsId: String? = nil
    /// The pencil this invoice confirms; saving links the two
    var holdId: String? = nil
}


/// What the client routes take. Rates go as strings: PUT only accepts strings, and an empty one clears the rate.
struct ClientPayload: Encodable {
    let name: String
    let attentionTo: String
    let addressLine1: String
    let addressLine2: String
    let city: String
    let state: String
    let postalCode: String
    let country: String
    let dayRate: String
    let perDiemWork: String
    let perDiemTravel: String
    /// All three overtime fields or none: a part-filled rule is stored as no rule
    let overtimeTierHours: String
    let overtimeFirstRate: String
    let overtimeAfterRate: String
    let travelWorkBill: String
    let travelWorkPerDiem: String
}

struct ProfilePayload: Encodable {
    let firstName: String
    let lastName: String
    let addressLine1: String
    let addressLine2: String
    let city: String
    let state: String
    let postalCode: String
    let country: String
    /// yyyy-mm-dd; omitted clears it
    let dateOfBirth: String?
    let iban: String
    let swiftBic: String
    let accountNumber: String
    let sortCode: String
    let bankAddress: String
    let currency: String
}

/// A pencil from `GET /api/holds`: dates held for a job before it's confirmed. Confirmed once it has
/// an invoice; the rules are in `HoldRules` (the web's `src/lib/holds.ts`).
struct Hold: Decodable, Identifiable, Hashable {
    struct ClientRef: Decodable, Hashable { let id: String; let name: String }
    struct InvoiceRef: Decodable, Hashable { let id: String; let invoiceNumber: String; let status: InvoiceStatus? }

    let id: String
    let showName: String
    /// yyyy-mm-dd, sorted
    let dates: [String]
    /// 1st or 2nd pencil
    let rank: Int
    let invoiceId: String?
    let client: ClientRef
    let invoice: InvoiceRef?

    var isPencilled: Bool { invoiceId == nil }
}

struct HoldPayload: Encodable {
    let clientId: String
    let showName: String
    let dates: [String]
    let rank: Int
}
