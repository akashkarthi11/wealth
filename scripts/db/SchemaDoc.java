import java.io.PrintWriter;
import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;

// Read-only: reads information_schema of the Wealth database and writes tables.md and entities.md. Prints no secrets.
public class SchemaDoc {

	record Col(String name, String type, String udt, boolean nullable, String def, Integer len, Integer prec, Integer scale) {}

	record Idx(String name, String def) {
		boolean unique() { return def.startsWith("CREATE UNIQUE"); }
		boolean partial() { return def.contains(" WHERE "); }
		List<String> cols() {
			int u = def.indexOf(" USING ");
			int open = def.indexOf('(', u);
			int depth = 0, close = -1;
			for (int i = open; i < def.length(); i++) {
				if (def.charAt(i) == '(') depth++;
				if (def.charAt(i) == ')' && --depth == 0) { close = i; break; }
			}
			List<String> l = new ArrayList<>();
			for (String p : def.substring(open + 1, close).split(",")) l.add(p.trim().replace("\"", ""));
			return l;
		}
	}

	static final Map<String, List<Idx>> indexes = new TreeMap<>();

	record Fk(String table, List<String> cols, String tag) {}

	static final List<Fk> fks = new ArrayList<>();

	static final java.util.Set<String> LOGS = java.util.Set.of("wealth_api_audit", "wealth_audit_log", "wealth_job_runs", "wealth_scheduled_job_runs",
			"wealth_price_history", "wealth_sync_issues", "wealth_schema_migrations", "wealth_stock_advisor_agent_outputs",
			"wealth_stock_advisor_data_collection_runs", "wealth_stock_advisor_evaluations", "wealth_stock_advisor_predictions", "wealth_job_queue",
			"wealth_lend_comments", "wealth_data_version");

	static void writeReview(String out, Map<String, List<Col>> tables, Map<String, Map<String, List<String>>> keys, Map<String, List<Idx>> idx)
			throws Exception {
		List<String> noUnique = new ArrayList<>(), logs = new ArrayList<>(), userIdGaps = new ArrayList<>(), fkGaps = new ArrayList<>(),
				redundant = new ArrayList<>();
		for (String t : tables.keySet()) {
			List<Idx> l = idx.getOrDefault(t, List.of());
			List<String> pk = new ArrayList<>();
			keys.getOrDefault(t, Map.of()).forEach((col, tags) -> { if (tags.contains("PK")) pk.add(col); });
			boolean surrogatePk = pk.equals(List.of("id"));
			boolean naturalKey = !surrogatePk || l.stream().anyMatch(i -> i.unique() && !i.cols().equals(List.of("id")));
			if (!naturalKey) (LOGS.contains(t) ? logs : noUnique).add("`" + t + "`");
			boolean hasUser = tables.get(t).stream().anyMatch(c -> c.name.equals("user_id"));
			if (hasUser && l.stream().noneMatch(i -> !i.partial() && i.cols().get(0).equals("user_id")))
				userIdGaps.add("`" + t + "`" + (l.stream().anyMatch(i -> i.cols().get(0).equals("user_id")) ? " (only a partial index leads with user_id)" : ""));
			for (Fk fk : fks) {
				if (!fk.table.equals(t)) continue;
				int n = fk.cols.size();
				// Covered when an index leads with the FK's own id column (ids are unique), or with exactly the FK's columns.
				boolean covered = l.stream().anyMatch(i -> {
					String first = i.cols().get(0);
					if (fk.cols.contains(first) && !first.equals("user_id")) return true;
					return i.cols().size() >= n && new java.util.HashSet<>(i.cols().subList(0, n)).equals(new java.util.HashSet<>(fk.cols));
				});
				if (!covered) fkGaps.add("`" + t + "` " + fk.tag);
			}
			for (Idx a : l) {
				if (a.unique() || a.partial()) continue;
				for (Idx b : l) {
					if (a == b || b.partial()) continue;
					List<String> ac = a.cols(), bc = b.cols();
					if (bc.size() >= ac.size() && bc.subList(0, ac.size()).equals(ac) && (bc.size() > ac.size() || a.name.compareTo(b.name) > 0)) {
						redundant.add("`" + t + "`: `" + a.name + "` (" + String.join(", ", ac) + ") is covered by `" + b.name + "` (" + String.join(", ", bc) + ")");
						break;
					}
				}
			}
		}
		try (PrintWriter w = new PrintWriter(out + "/db-review.md", StandardCharsets.UTF_8)) {
			w.println("# Database review: duplicates and indexes");
			w.println();
			w.println("Generated with [tables.md](tables.md) from the live schema (read only), 2026-11-26. Checks are mechanical; each finding is "
					+ "confirmed against the queries before anything changes. The schema is frozen until the cut-over (design D-1), so fixes go in "
					+ "as normal migrations after it, unless the owner decides otherwise.");
			w.println();
			w.println("## 1. Business tables keyed only by a generated `id` (" + noUnique.size() + ")");
			w.println();
			w.println("Tables whose primary key is already a natural key (for example `(account_id, as_of)`) cannot hold the same row twice and are "
					+ "not listed. These have only a generated `id` and no other unique key, so nothing in the database stops a repeat. Each needs a "
					+ "natural key, or the service must check before insert (and say so in its module section).");
			w.println();
			noUnique.forEach(x -> w.println("- " + x));
			w.println();
			w.println("Logs, queues and runs, where repeated rows are expected: " + String.join(", ", logs) + ".");
			w.println();
			w.println("## 2. Tables with `user_id` but no index that starts with it (" + userIdGaps.size() + ")");
			w.println();
			w.println("Every BSS query filters by `user_id` (design D-4), so these are scanned in full as they grow.");
			w.println();
			userIdGaps.forEach(x -> w.println("- " + x));
			w.println();
			w.println("## 3. Foreign keys with no index that starts with the column (" + fkGaps.size() + ")");
			w.println();
			w.println("Joins and deletes on the parent scan the child table.");
			w.println();
			fkGaps.forEach(x -> w.println("- " + x));
			w.println();
			w.println("## 4. Indexes covered by another index (" + redundant.size() + ")");
			w.println();
			w.println("Kept only if a plan shows they are used; otherwise they slow writes for nothing.");
			w.println();
			redundant.forEach(x -> w.println("- " + x));
			w.println();
			w.println("## 5. The same fact stored in two models (v1 and v2)");
			w.println();
			w.println("Not found by the checks above; taken from the old code. The v2 account model is the default (2026-11-11), but v1 tables are "
					+ "still written:");
			w.println();
			w.println("- Prices: the daily refresh writes `wealth_market_prices` (v1, per legacy asset) and `wealth_instrument_prices` (v2, per "
					+ "instrument) (`refresh-market-prices.js`). `wealth_price_history` archives the v1 quote.");
			w.println("- Fixed deposits: `positions.js` writes a `FIXED_DEPOSIT` row in `wealth_positions` (v1) or a `fixed_deposit` account and its "
					+ "first balance (v2).");
			w.println("- Investments: `wealth_investment_assets` and `wealth_positions` (v1) beside `wealth_holdings` and `wealth_instruments` (v2).");
			w.println("- Account balance: `wealth_accounts.current_balance`, `balance_as_of`, `balance_status` copy the latest verified row of "
					+ "`wealth_account_balances` (`balances.js`: \"a verified, newer bank balance also updates the legacy account columns\"). The two "
					+ "even differ in precision: `numeric(18,2)` against `numeric(20,4)`. The new stack reads balances from `wealth_v_latest_balances` "
					+ "only. While the old app still runs on the same database (migration rule 4), the BSS keeps updating the copy exactly as the old "
					+ "code does; the columns are dropped after the cut-over.");
			w.println();
			w.println("**Rule for the new stack:** the BSS reads and writes **v2 only**. v1 tables are not given entities or APIs unless a screen "
					+ "still needs them for parity (`?model=v1` on the dashboard and the reconcile screen). They are removed after the cut-over, by "
					+ "migration, once nothing reads them.");
			w.println();
			w.println("## 6. Rules for every new query");
			w.println();
			w.println("- Starts with `WHERE user_id = CAST(? AS UUID)` and uses an index that leads with `user_id` (§2 lists the gaps).");
			w.println("- Lists are paged by a key the index sorts by (keyset, `occurred_on, id`), never `OFFSET` on a large table.");
			w.println("- No function on an indexed column in `WHERE` (`lower(email)` needs a matching expression index; dates are compared as dates).");
			w.println("- Writes that may repeat (agents, uploads, retries) use the table's natural key with `ON CONFLICT DO NOTHING` or a check, "
					+ "never a blind insert (§1 lists tables without one).");
			w.println("- Each module section in the plan names the index each of its list queries uses; a missing one is added by migration "
					+ "after the cut-over, with a plan (`EXPLAIN`) before and after.");
		}
		System.out.println("noUnique=" + noUnique.size() + " userIdGaps=" + userIdGaps.size() + " fkGaps=" + fkGaps.size() + " redundant=" + redundant.size());
	}

	static final Map<String, String> MODULE = new LinkedHashMap<>();
	static {
		String[][] m = {
			{"users", "customers"}, {"session", "customers"},
			{"role_menus", "admin"}, {"snapshots", "admin"}, {"audit_log", "admin"},
			{"accounts", "accounts"}, {"account_subtypes", "accounts"}, {"account_balances", "accounts"}, {"account_splits", "accounts"},
			{"account_split_balances", "accounts"}, {"account_split_moves", "accounts"}, {"data_version", "accounts"},
			{"transactions", "transactions"}, {"category_symbols", "transactions"}, {"templates", "transactions"},
			{"holdings", "investments"}, {"positions", "investments"}, {"instruments", "investments"}, {"instrument_prices", "investments"},
			{"market_prices", "investments"}, {"price_history", "investments"}, {"investment_assets", "investments"}, {"broker_ledger", "investments"},
			{"interest_ledger", "interest"}, {"interest_links", "interest"}, {"interest_products", "interest"}, {"interest_rates", "interest"},
			{"interest_statements", "interest"}, {"interest_sources", "interest"},
			{"recurring_obligations", "obligations"}, {"payment_occurrences", "obligations"}, {"planned_bills", "obligations"}, {"subscriptions", "obligations"},
			{"reward_programs", "rewards"}, {"reward_balances", "rewards"}, {"reward_events", "rewards"}, {"account_offers", "rewards"}, {"offer_uses", "rewards"},
			{"people", "people"}, {"person_aliases", "people"}, {"person_entries", "people"}, {"person_rollups", "people"}, {"bill_splits", "people"},
			{"bill_split_shares", "people"}, {"lend_requests", "people"}, {"lend_comments", "people"},
			{"upload_screenshots", "uploads"}, {"email_imports", "uploads"},
			{"data_quality_acceptances", "quality"}, {"sync_issues", "quality"},
			{"job_queue", "jobs"}, {"job_runs", "jobs"}, {"scheduled_jobs", "jobs"}, {"scheduled_job_runs", "jobs"},
			{"provider_api_keys", "advisor"}, {"api_audit", "advisor"}, {"schema_migrations", "system"},
		};
		for (String[] e : m) MODULE.put("wealth_" + e[0], e[1]);
	}

	static String moduleOf(String table) {
		if (MODULE.containsKey(table)) return MODULE.get(table);
		if (table.startsWith("wealth_stock_advisor_")) return "advisor";
		return "unassigned";
	}

	static String camel(String s, boolean upperFirst) {
		StringBuilder b = new StringBuilder();
		boolean up = upperFirst;
		for (char ch : s.toCharArray()) {
			if (ch == '_') { up = true; continue; }
			b.append(up ? Character.toUpperCase(ch) : ch);
			up = false;
		}
		return b.toString();
	}

	static String singular(String w) {
		if (w.endsWith("ies")) return w.substring(0, w.length() - 3) + "y";
		if (w.endsWith("sses") || w.endsWith("ases") || w.endsWith("xes")) return w.substring(0, w.length() - 2);
		if (w.endsWith("s") && !w.endsWith("ss")) return w.substring(0, w.length() - 1);
		return w;
	}

	static String entityName(String table) {
		String rest = table.substring("wealth_".length());
		String[] parts = rest.split("_");
		parts[parts.length - 1] = singular(parts[parts.length - 1]);
		return "Wealth" + camel(String.join("_", parts), true) + "Entity";
	}

	static String sqlType(Col c) {
		String t = c.udt;
		if (c.type.equals("ARRAY")) return t.substring(1) + "[]";
		if (t.equals("numeric") && c.prec != null) return "numeric(" + c.prec + "," + c.scale + ")";
		if ((t.equals("varchar") || t.equals("bpchar")) && c.len != null) return t + "(" + c.len + ")";
		return t;
	}

	static String javaType(Col c) {
		if (c.type.equals("ARRAY")) return "String[]";
		return switch (c.udt) {
			case "uuid", "text", "varchar", "bpchar", "citext", "inet" -> "String";
			case "numeric" -> "BigDecimal";
			case "int4" -> "Integer";
			case "int8" -> "Long";
			case "int2" -> "Short";
			case "bool" -> "Boolean";
			case "date" -> "Date";
			case "timestamptz", "timestamp" -> "Timestamp";
			case "jsonb", "json" -> "String (JSON)";
			case "float8", "float4" -> "Double (not money)";
			case "bytea" -> "byte[]";
			default -> "String (" + c.udt + ")";
		};
	}

	public static void main(String[] args) throws Exception {
		String url = System.getenv("WEALTH_JDBC_URL");
		if (!url.startsWith("jdbc:")) url = "jdbc:" + url;
		String out = args[0];
		Map<String, List<Col>> tables = new TreeMap<>();
		Map<String, Map<String, List<String>>> keys = new TreeMap<>();
		List<String> views = new ArrayList<>();
		indexes.clear();
		try (Connection c = DriverManager.getConnection(url, System.getenv("WEALTH_DB_USERNAME"), System.getenv("WEALTH_DB_PASSWORD"));
				Statement s = c.createStatement()) {
			c.setReadOnly(true);
			try (ResultSet r = s.executeQuery("SELECT c.table_name, c.column_name, c.data_type, c.udt_name, c.is_nullable, c.column_default, "
					+ "c.character_maximum_length, c.numeric_precision, c.numeric_scale FROM information_schema.columns c "
					+ "JOIN information_schema.tables t ON t.table_name = c.table_name AND t.table_schema = c.table_schema "
					+ "WHERE c.table_schema = 'public' AND t.table_type = 'BASE TABLE' AND c.table_name LIKE 'wealth\\_%' "
					+ "ORDER BY c.table_name, c.ordinal_position")) {
				while (r.next()) {
					tables.computeIfAbsent(r.getString(1), k -> new ArrayList<>()).add(new Col(r.getString(2), r.getString(3), r.getString(4),
							"YES".equals(r.getString(5)), r.getString(6), (Integer) r.getObject(7), (Integer) r.getObject(8), (Integer) r.getObject(9)));
				}
			}
			String cols = "array_to_string(ARRAY(SELECT a.attname FROM unnest(%s) WITH ORDINALITY k(n, o) JOIN pg_attribute a "
					+ "ON a.attrelid = %s AND a.attnum = k.n ORDER BY k.o), ',')";
			try (ResultSet r = s.executeQuery("SELECT cl.relname, con.contype, " + String.format(cols, "con.conkey", "con.conrelid") + ", fcl.relname, "
					+ String.format(cols, "con.confkey", "con.confrelid") + " FROM pg_constraint con JOIN pg_class cl ON cl.oid = con.conrelid "
					+ "JOIN pg_namespace ns ON ns.oid = cl.relnamespace LEFT JOIN pg_class fcl ON fcl.oid = con.confrelid "
					+ "WHERE ns.nspname = 'public' AND cl.relname LIKE 'wealth\\_%' AND con.contype IN ('p', 'u', 'f') ORDER BY 1, 2, 3")) {
				while (r.next()) {
					String table = r.getString(1), type = r.getString(2);
					List<String> keyCols = List.of(r.getString(3).split(","));
					String tag = switch (type) {
						case "p" -> "PK";
						case "u" -> keyCols.size() == 1 ? "UQ" : "UQ (" + String.join(", ", keyCols) + ")";
						default -> "FK (" + String.join(", ", keyCols) + ") → " + r.getString(4) + "("
								+ r.getString(5).replace(",", ", ") + ")";
					};
					if (type.equals("f")) fks.add(new Fk(table, keyCols, tag));
					for (String col : type.equals("f") ? keyCols.subList(0, 1) : keyCols) {
						List<String> l = keys.computeIfAbsent(table, k -> new TreeMap<>()).computeIfAbsent(col, k -> new ArrayList<>());
						if (!l.contains(tag)) l.add(tag);
					}
				}
			}
			try (ResultSet r = s.executeQuery("SELECT table_name FROM information_schema.views WHERE table_schema = 'public' AND table_name LIKE 'wealth\\_%' ORDER BY 1")) {
				while (r.next()) views.add(r.getString(1));
			}
			try (ResultSet r = s.executeQuery("SELECT tablename, indexname, indexdef FROM pg_indexes WHERE schemaname = 'public' AND tablename LIKE 'wealth\\_%' ORDER BY 1, 2")) {
				while (r.next()) indexes.computeIfAbsent(r.getString(1), k -> new ArrayList<>()).add(new Idx(r.getString(2), r.getString(3)));
			}
		}
		writeReview(out, tables, keys, indexes);

		Map<String, List<String>> byModule = new LinkedHashMap<>();
		for (String m : new String[] {"customers", "admin", "accounts", "transactions", "investments", "interest", "obligations", "rewards", "people",
				"uploads", "quality", "jobs", "advisor", "system", "unassigned"}) byModule.put(m, new ArrayList<>());
		for (String t : tables.keySet()) byModule.get(moduleOf(t)).add(t);

		try (PrintWriter w = new PrintWriter(out + "/tables.md", StandardCharsets.UTF_8)) {
			w.println("# Tables");
			w.println();
			w.println("Generated from `information_schema` of the new Wealth database (read only) on 2026-11-26. **" + tables.size() + " tables, "
					+ views.size() + " views.** Do not edit by hand: regenerate after a migration. The schema is frozen until the cut-over (design D-1, D7).");
			w.println();
			w.println("Keys: PK primary key, UQ unique, FK foreign key. Module = the module that owns writes to the table.");
			w.println();
			w.println("## Tables by module");
			w.println();
			w.println("| Module | Tables |");
			w.println("|---|---|");
			byModule.forEach((m, l) -> { if (!l.isEmpty()) w.println("| " + m + " | " + String.join(", ", l.stream().map(t -> "[`" + t + "`](#" + t.replace("_", "_") + ")").toList()) + " |"); });
			w.println();
			w.println("**Views** (read only, not entities): " + String.join(", ", views.stream().map(v -> "`" + v + "`").toList()));
			w.println();
			byModule.forEach((m, l) -> {
				if (l.isEmpty()) return;
				w.println("## Module: " + m);
				w.println();
				for (String t : l) {
					w.println("### " + t);
					w.println();
					w.println("| Column | Type | Null | Default | Key |");
					w.println("|---|---|---|---|---|");
					Map<String, List<String>> k = keys.getOrDefault(t, Map.of());
					for (Col col : tables.get(t)) {
						String def = col.def == null ? "" : "`" + col.def.replace("|", "\\|") + "`";
						w.println("| `" + col.name + "` | " + sqlType(col) + " | " + (col.nullable ? "yes" : "no") + " | " + def + " | "
								+ String.join(", ", k.getOrDefault(col.name, List.of())) + " |");
					}
					w.println();
					List<Idx> il = indexes.getOrDefault(t, List.of());
					if (!il.isEmpty()) {
						w.println("Indexes:");
						w.println();
						for (Idx i : il) w.println("- `" + i.name + "`: " + (i.unique() ? "unique " : "") + "(" + String.join(", ", i.cols()) + ")"
								+ (i.partial() ? " where " + i.def.substring(i.def.indexOf(" WHERE ") + 7) : ""));
						w.println();
					}
				}
			});
		}

		try (PrintWriter w = new PrintWriter(out + "/entities.md", StandardCharsets.UTF_8)) {
			w.println("# Entities");
			w.println();
			w.println("One BSS entity per table, generated from the same schema read as [tables.md](tables.md). Package `com.wealth.bss.common.model.entity`; "
					+ "every entity extends `GenericEntity` (design §3). Type mapping follows design D-3: `uuid` → `String`, `numeric` → `BigDecimal` "
					+ "(money is never `double`), `date` → `java.util.Date`, `timestamptz` → `java.sql.Timestamp`, `jsonb` → `String` read with Jackson. "
					+ "An entity is created only when its module is built; this list is the target, not code to generate in one go.");
			w.println();
			w.println("**Already built:** `WealthUserEntity` (id, email, role, sessionVersion, createdAt) and `WealthUserCredentialEntity` "
					+ "(adds passwordHash; used only for sign-in and password writes) on `wealth_users`.");
			w.println();
			w.println("| Module | Table | Entity |");
			w.println("|---|---|---|");
			byModule.forEach((m, l) -> l.forEach(t -> w.println("| " + m + " | `" + t + "` | `" + entityName(t) + "` |")));
			w.println();
			byModule.forEach((m, l) -> {
				if (l.isEmpty()) return;
				w.println("## Module: " + m);
				w.println();
				for (String t : l) {
					w.println("### " + entityName(t) + " (`" + t + "`)");
					w.println();
					w.println("| Field | Java type | Column |");
					w.println("|---|---|---|");
					for (Col col : tables.get(t)) w.println("| `" + camel(col.name, false) + "` | " + javaType(col) + " | `" + col.name + "` |");
					w.println();
				}
			});
		}
		int cols = tables.values().stream().mapToInt(List::size).sum();
		System.out.println("tables=" + tables.size() + " columns=" + cols + " views=" + views.size() + " unassigned=" + byModule.get("unassigned"));
	}
}
