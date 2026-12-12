import Link from "next/link";
import Header from "@/components/Header";
import { supabase } from "@/lib/supabase";

type Team = {
  id: number;
  name: string;
  short_name: string;
  crest_url: string | null;
};

type Match = {
  id: number;
  home_team_id: number | null;
  away_team_id: number | null;
  home_score: number | null;
  away_score: number | null;
  result_type: string | null;
  status: string | null;
  group_name: string | null;
  matchday?: number | null;
};

export default async function StandingsPage({
  params,
}: {
  params: Promise<{ competition: string; season: string }>;
}) {
  const {
    competition: encodedCompetition,
    season: encodedSeason,
  } = await params;

  const competition = decodeURIComponent(encodedCompetition);
  const season = decodeURIComponent(encodedSeason);

  const { data: matches } = await supabase
    .from("matches")
    .select(
      "id, home_team_id, away_team_id, home_score, away_score, result_type, status, group_name, matchday"
    )
    .eq("competition", competition)
    .eq("season", season);

  const allMatches = (matches || []) as Match[];

  const isSsaSuperCup2025 =
    competition.trim().toLowerCase() === "ssa super cup" &&
    season.trim() === "2025";

  const isSsaSuperCup2026 =
    competition.trim().toLowerCase() === "ssa super cup" &&
    season.trim() === "2026";

  const isSsaSuperCup = isSsaSuperCup2025 || isSsaSuperCup2026;

  const teamIds = [
    ...new Set(
      allMatches
        .flatMap((match) => [match.home_team_id, match.away_team_id])
        .filter((id): id is number => id !== null)
    ),
  ];

  let allTeams: Team[] = [];

  if (isSsaSuperCup) {
    const { data: teams } = await supabase
      .from("teams")
      .select("id, name, short_name, crest_url");

    allTeams = (teams || []) as Team[];
  } else if (teamIds.length > 0) {
    const { data: teams } = await supabase
      .from("teams")
      .select("id, name, short_name, crest_url")
      .in("id", teamIds);

    allTeams = (teams || []) as Team[];
  }

  if (isSsaSuperCup) {
    const cupMatches = [...allMatches].sort((a, b) => a.id - b.id);
    const teamById = new Map(allTeams.map((team) => [team.id, team]));

    const stageText = (match: Match) =>
      `${match.group_name || ""} ${String(match.matchday ?? "")}`
        .toLowerCase()
        .replace(/[_-]+/g, " ")
        .replace(/\s+/g, " ")
        .trim();

    const findStage = (
      stage: "po1" | "po2" | "sf1" | "sf2" | "final",
      fallbackIndex: number
    ): Match | null => {
      const found = cupMatches.find((match) => {
        const label = stageText(match);

        if (stage === "po1") return /\b(po\s*1|play off 1|playoff 1)\b/.test(label);
        if (stage === "po2") return /\b(po\s*2|play off 2|playoff 2)\b/.test(label);
        if (stage === "sf1") return /\b(sf\s*1|semi final 1|semifinal 1)\b/.test(label);
        if (stage === "sf2") return /\b(sf\s*2|semi final 2|semifinal 2)\b/.test(label);
        return /\bfinal\b/.test(label) && !/\bsemi\b/.test(label);
      });

      return found || cupMatches[fallbackIndex] || null;
    };

    const playOff1 = isSsaSuperCup2025 ? cupMatches[0] || null : findStage("po1", 0);
    const playOff2 = isSsaSuperCup2025 ? cupMatches[1] || null : findStage("po2", 1);
    const semi1 = isSsaSuperCup2025 ? cupMatches[2] || null : findStage("sf1", 2);
    const semi2 = isSsaSuperCup2025 ? cupMatches[3] || null : findStage("sf2", 3);
    const finalMatch = findStage("final", 4);

    const matchWinner = (match: Match | null): Team | null => {
      if (
        !match ||
        match.status?.toLowerCase() !== "finished" ||
        match.home_score === null ||
        match.away_score === null ||
        (match.home_score === match.away_score &&
          match.result_type !== "penalties_home" &&
          match.result_type !== "penalties_away")
      ) return null;

      const winnerId =
        match.home_score === match.away_score
          ? match.result_type === "penalties_home"
            ? match.home_team_id
            : match.result_type === "penalties_away"
              ? match.away_team_id
              : null
          : match.home_score > match.away_score
            ? match.home_team_id
            : match.away_team_id;

      return winnerId === null ? null : teamById.get(winnerId) || null;
    };

    const playOffWinner1 = matchWinner(playOff1);
    const playOffWinner2 = matchWinner(playOff2);
    const semiWinner1 = matchWinner(semi1);
    const semiWinner2 = matchWinner(semi2);
    const champion = matchWinner(finalMatch);

    const findTeamByName = (name: string): Team | null => {
      const normalized = name.trim().toLowerCase();
      if (!normalized || normalized.startsWith("winner of ")) return null;

      return allTeams.find(
        (team) =>
          team.name.trim().toLowerCase() === normalized ||
          team.short_name.trim().toLowerCase() === normalized
      ) || null;
    };

    const renderCupMatch = (
      match: Match | null,
      title: string,
      fallbackHome: string,
      fallbackAway: string
    ) => {
      const home = (
        match?.home_team_id == null
          ? null
          : teamById.get(match.home_team_id) || null
      );

      const away = (
        match?.away_team_id == null
          ? null
          : teamById.get(match.away_team_id) || null
      );
      const complete =
        match !== null &&
        match.status?.toLowerCase() === "finished" &&
        match.home_score !== null &&
        match.away_score !== null;
      const tied = complete && match!.home_score === match!.away_score;
      const homeWon =
        complete &&
        (match!.home_score! > match!.away_score! ||
          (tied && match!.result_type === "penalties_home"));
      const awayWon =
        complete &&
        (match!.away_score! > match!.home_score! ||
          (tied && match!.result_type === "penalties_away"));

      const renderCupTeam = (
        team: Team | null,
        fallback: string,
        won: boolean
      ) => (
        <span className="flex min-w-0 items-center gap-2">
          {team?.crest_url ? (
            <img
              src={team.crest_url}
              alt={`${team.name} crest`}
              className="h-8 w-8 shrink-0 object-contain"
              loading="lazy"
            />
          ) : (
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-black text-slate-500">
              {(team?.short_name || fallback).slice(0, 2).toUpperCase()}
            </span>
          )}
          <span className="min-w-0 break-words font-bold">
            {team?.name || fallback}
            {won ? " ✓" : ""}
          </span>
        </span>
      );

      return (
        <article
          key={match?.id ?? title}
          className="rounded-2xl border border-sky-100 bg-white p-4 shadow-sm"
        >
          <p className="mb-4 text-xs font-black uppercase tracking-widest text-sky-700">
            {title}
          </p>

          <div className={`flex items-center justify-between gap-3 ${homeWon ? "text-emerald-700" : "text-slate-900"}`}>
            {renderCupTeam(home, fallbackHome, homeWon)}
            <span className="shrink-0 font-black tabular-nums">
              {complete ? match!.home_score : "–"}
            </span>
          </div>

          <div className="my-3 border-t border-slate-100" />

          <div className={`flex items-center justify-between gap-3 ${awayWon ? "text-emerald-700" : "text-slate-900"}`}>
            {renderCupTeam(away, fallbackAway, awayWon)}
            <span className="shrink-0 font-black tabular-nums">
              {complete ? match!.away_score : "–"}
            </span>
          </div>

          <p className="mt-4 text-xs font-semibold capitalize text-slate-500">
            {match?.status || "Scheduled"}
          </p>
        </article>
      );
    };

    return (
      <>
        <Header />
        <main className="min-h-screen bg-sky-50">
          <section className="border-b border-sky-100 bg-white">
            <div className="mx-auto max-w-7xl px-5 py-10 sm:py-14">
              <Link
                href={`/competitions/${encodeURIComponent(competition)}/${encodeURIComponent(season)}`}
                className="text-xs font-black uppercase tracking-widest text-sky-600 hover:text-sky-800"
              >
                ← {competition} · {season}
              </Link>
              <p className="mt-6 text-xs font-black uppercase tracking-[0.2em] text-sky-600">
                Knockout tournament
              </p>
              <h1 className="mt-2 text-4xl font-black tracking-tight text-slate-900 sm:text-5xl">
                {competition}
              </h1>
              <p className="mt-2 text-sm font-bold text-slate-500">
                {season} · Win to advance
              </p>
            </div>
          </section>

          <section className="mx-auto max-w-7xl px-5 py-8 sm:py-12">
            <div className="mb-8 rounded-2xl border border-sky-100 bg-white p-5">
              <h2 className="text-lg font-black text-slate-900">Tournament bracket</h2>
              <p className="mt-2 text-sm leading-6 text-slate-600">
                {isSsaSuperCup2025
                  ? "Quarter-finals lead to the semi-finals, followed by the final."
                  : "Play-offs lead to the semi-finals, followed by the final."}
                {" "}This competition has no league table or points ranking.
              </p>
            </div>

            <div className="grid gap-8 lg:grid-cols-3">
              <section>
                <h2 className="mb-4 text-xl font-black text-slate-900">
                  {isSsaSuperCup2025 ? "1. Quarter-finals" : "1. Play-offs"}
                </h2>
                <div className="space-y-4">
                  {renderCupMatch(playOff1, isSsaSuperCup2025 ? "Quarter-final 1" : "Play-off 1", "Home team", "Away team")}
                  {renderCupMatch(playOff2, isSsaSuperCup2025 ? "Quarter-final 2" : "Play-off 2", "Home team", "Away team")}
                </div>
              </section>

              <section>
                <h2 className="mb-4 text-xl font-black text-slate-900">2. Semi-finals</h2>
                <div className="space-y-4">
                  {renderCupMatch(semi1, "Semi-final 1", "Home team", "Away team")}
                  {renderCupMatch(semi2, "Semi-final 2", "Home team", "Away team")}
                </div>
              </section>

              <section>
                <h2 className="mb-4 text-xl font-black text-slate-900">3. Final</h2>
                {renderCupMatch(finalMatch, "Final", "Home team", "Away team")}

                {champion && (
                  <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-4">
                    <p className="text-xs font-black uppercase tracking-widest text-amber-800">
                      Champions
                    </p>
                    <p className="mt-1 text-lg font-black text-slate-900">
                      {champion.name}
                    </p>
                  </div>
                )}
              </section>
            </div>

            {cupMatches.length === 0 && (
              <p className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                No Super Cup fixtures were found for this season.
              </p>
            )}
          </section>
        </main>
      </>
    );
  }

  const groups = [
    ...new Set(
      allMatches
        .map((match) => match.group_name)
        .filter(
          (group): group is string =>
            Boolean(group && group.trim())
        )
    ),
  ];

  const isSpl2023 =
    competition.trim().toLowerCase() === "shillong premier league" &&
    season.trim() === "2023";

  const isSsaFirstDivision =
    competition.trim().toLowerCase() === "ssa first division";

  const isSsaChampionCup2026 =
    competition.trim().toLowerCase() === "ssa champion cup" &&
    season.trim() === "2026";

  const isSsaSecondDivision2026 =
    competition.trim().toLowerCase() === "ssa second division" &&
    season.trim() === "2026";

  const phaseNames = ["bottom league", "semi-final", "final", "playoff"];
  const leagueGroups =
    isSpl2023 || isSsaFirstDivision || isSsaChampionCup2026 || isSsaSecondDivision2026
      ? groups.filter((group) =>
          !phaseNames.includes(group.trim().toLowerCase())
        )
      : groups;
  const isGrouped = leagueGroups.length > 0;

  const spl2023LeagueMatches = isSpl2023
    ? allMatches.filter(
        (match) =>
          !/^(semifinal|semi-final|final)\b/i.test(
            String(match.matchday || "").trim()
          )
      )
    : allMatches;

  function calculateTable(groupMatches: Match[]) {
    const finishedMatches = groupMatches.filter(
      (match) =>
        match.status === "finished" &&
        match.home_team_id !== null &&
        match.away_team_id !== null &&
        match.home_score !== null &&
        match.away_score !== null
    );

    const teamIds = new Set<number>();

    groupMatches.forEach((match) => {
      if (match.home_team_id !== null) {
        teamIds.add(match.home_team_id);
      }

      if (match.away_team_id !== null) {
        teamIds.add(match.away_team_id);
      }
    });

    const table = allTeams
      .filter((team) => teamIds.has(team.id))
      .map((team) => ({
        team,
        played: 0,
        wins: 0,
        draws: 0,
        losses: 0,
        goalsFor: 0,
        goalsAgainst: 0,
        points: 0,
      }));

    const tableMap = new Map(
      table.map((row) => [row.team.id, row])
    );

    finishedMatches.forEach((match) => {
      const home = tableMap.get(match.home_team_id!);
      const away = tableMap.get(match.away_team_id!);

      if (!home || !away) return;

      home.played += 1;
      away.played += 1;

      home.goalsFor += match.home_score!;
      home.goalsAgainst += match.away_score!;

      away.goalsFor += match.away_score!;
      away.goalsAgainst += match.home_score!;

      if (match.home_score! > match.away_score!) {
        home.wins += 1;
        home.points += 3;
        away.losses += 1;
      } else if (match.home_score! < match.away_score!) {
        away.wins += 1;
        away.points += 3;
        home.losses += 1;
      } else {
        home.draws += 1;
        away.draws += 1;
        home.points += 1;
        away.points += 1;
      }
    });

    if (competition.trim().toLowerCase() !== "ssa first division") {
      // Preserve the existing ranking for every other competition.
      table.sort((a, b) => {
        const gdA = a.goalsFor - a.goalsAgainst;
        const gdB = b.goalsFor - b.goalsAgainst;

        return (
          b.points - a.points ||
          gdB - gdA ||
          b.goalsFor - a.goalsFor ||
          a.team.name.localeCompare(b.team.name)
        );
      });
    } else {
      // SSA 1st Division: points first, then head-to-head points.
      table.sort((a, b) => b.points - a.points);

      const rankedTable: typeof table = [];

      for (let start = 0; start < table.length;) {
        let end = start + 1;

        while (
          end < table.length &&
          table[end].points === table[start].points
        ) {
          end++;
        }

        const tiedTeams = table.slice(start, end);

        if (tiedTeams.length > 1) {
          const tiedIds = new Set(
            tiedTeams.map((row) => row.team.id)
          );

          const h2hPoints = new Map<number, number>(
            tiedTeams.map((row) => [row.team.id, 0])
          );

          finishedMatches.forEach((match) => {
            const homeId = match.home_team_id!;
            const awayId = match.away_team_id!;

            if (!tiedIds.has(homeId) || !tiedIds.has(awayId)) {
              return;
            }

            if (match.home_score! > match.away_score!) {
              h2hPoints.set(homeId, h2hPoints.get(homeId)! + 3);
            } else if (match.home_score! < match.away_score!) {
              h2hPoints.set(awayId, h2hPoints.get(awayId)! + 3);
            } else {
              h2hPoints.set(homeId, h2hPoints.get(homeId)! + 1);
              h2hPoints.set(awayId, h2hPoints.get(awayId)! + 1);
            }
          });

          tiedTeams.sort(
            (a, b) =>
              h2hPoints.get(b.team.id)! - h2hPoints.get(a.team.id)! ||
              a.team.name.localeCompare(b.team.name)
          );
        }

        rankedTable.push(...tiedTeams);
        start = end;
      }

      table.splice(0, table.length, ...rankedTable);
    }

    return table;
  }

  const regularStandingsTables = isSpl2023
    ? [{ group: null, table: calculateTable(spl2023LeagueMatches) }]
    : isGrouped
      ? leagueGroups.map((group) => ({
          group,
          table: calculateTable(
            allMatches.filter(
              (match) => match.group_name?.trim() === group
            )
          ),
        }))
      : [{ group: null, table: calculateTable(allMatches) }];

  const bottomLeagueMatches = isSsaFirstDivision
    ? allMatches.filter(
        (match) => match.group_name?.trim().toLowerCase() === "bottom league"
      )
    : [];

  const bottomLeagueFinishedMatches = bottomLeagueMatches.filter(
    (match) =>
      match.status === "finished" &&
      match.home_team_id !== null &&
      match.away_team_id !== null &&
      match.home_score !== null &&
      match.away_score !== null
  );

  const bottomLeagueComplete =
    bottomLeagueMatches.length > 0 &&
    bottomLeagueFinishedMatches.length === bottomLeagueMatches.length;


  // SSA First Division promotion play-offs: derive teams and outcomes from fixtures.
  const promotionMatches = isSsaFirstDivision
    ? allMatches.filter((match) =>
        ["semi-final", "final"].includes(
          String(match.group_name || "").trim().toLowerCase()
        )
      )
    : [];

  const semiFinals = promotionMatches
    .filter(
      (match) =>
        String(match.group_name || "").trim().toLowerCase() === "semi-final"
    )
    .sort((a, b) => Number(a.matchday || 0) - Number(b.matchday || 0));

  const championCupSemiFinals = isSsaChampionCup2026
    ? allMatches
        .filter(
          (match) =>
            String(match.group_name || "").trim().toLowerCase() === "semi-final"
        )
        .sort((a, b) => Number(a.matchday || 0) - Number(b.matchday || 0))
    : [];

  const championCupFinal = isSsaChampionCup2026
    ? allMatches.find(
        (match) =>
          String(match.group_name || "").trim().toLowerCase() === "final"
      ) || null
    : null;

  const secondDivisionPlayoffMatches = isSsaSecondDivision2026
    ? allMatches.filter(
        (match) =>
          String(match.group_name || "").trim().toLowerCase() === "playoff"
      )
    : [];

  const secondDivisionQuarterfinals = secondDivisionPlayoffMatches
    .filter((match) =>
      /quarter[ -]?final/i.test(String(match.matchday || ""))
    )
    .sort((a, b) => a.id - b.id);

  const secondDivisionSemifinals = secondDivisionPlayoffMatches
    .filter((match) =>
      /semi[ -]?final/i.test(String(match.matchday || ""))
    )
    .sort((a, b) => a.id - b.id);

  const secondDivisionFinal =
    secondDivisionPlayoffMatches.find(
      (match) => /^final$/i.test(String(match.matchday || "").trim())
    ) || null;

  const spl2023PlayoffMatches = isSpl2023
    ? allMatches.filter((match) =>
        /^semi-?final\s*[12]$|^final$/i.test(
          String(match.matchday || "").trim()
        )
      )
    : [];

  const spl2023SemiFinals = spl2023PlayoffMatches
    .filter((match) =>
      /^semi-?final\s*[12]$/i.test(String(match.matchday || "").trim())
    )
    .sort((a, b) =>
      String(a.matchday).localeCompare(String(b.matchday))
    );

  const spl2023Final =
    spl2023PlayoffMatches.find((match) =>
      /^final$/i.test(String(match.matchday || "").trim())
    ) || null;

  const finalMatch = promotionMatches.find(
    (match) =>
      String(match.group_name || "").trim().toLowerCase() === "final"
  );

  const teamsById = new Map(allTeams.map((team) => [team.id, team]));
  const promotionContenders = new Map<number, Team>();

  for (const match of semiFinals) {
    for (const id of [match.home_team_id, match.away_team_id]) {
      if (id !== null) {
        const team = teamsById.get(id);
        if (team) promotionContenders.set(id, team);
      }
    }
  }

  const promotedTeamIds = new Set<number>();
  const eliminatedTeamIds = new Set<number>();
  let championTeamId: number | null = null;

  for (const match of semiFinals) {
    const complete =
      match.status === "finished" &&
      match.home_team_id !== null &&
      match.away_team_id !== null &&
      match.home_score !== null &&
      match.away_score !== null;

    if (!complete) continue;

    const penaltyWinner =
      match.id === 80 && match.result_type === "penalties_home"
        ? "home"
        : match.id === 80 && match.result_type === "penalties_away"
          ? "away"
          : null;

    if (!penaltyWinner && match.home_score === match.away_score) continue;

    const homeWon = penaltyWinner
      ? penaltyWinner === "home"
      : match.home_score! > match.away_score!;
    const winnerId = homeWon ? match.home_team_id! : match.away_team_id!;
    const loserId = homeWon ? match.away_team_id! : match.home_team_id!;

    promotedTeamIds.add(winnerId);
    eliminatedTeamIds.add(loserId);
  }

  if (finalMatch) {
    if (finalMatch.home_team_id !== null) {
      promotedTeamIds.add(finalMatch.home_team_id);
    }
    if (finalMatch.away_team_id !== null) {
      promotedTeamIds.add(finalMatch.away_team_id);
    }

    if (
      finalMatch.status === "finished" &&
      finalMatch.home_team_id !== null &&
      finalMatch.away_team_id !== null &&
      finalMatch.home_score !== null &&
      finalMatch.away_score !== null &&
      (finalMatch.home_score !== finalMatch.away_score ||
        (finalMatch.id === 80 &&
          (finalMatch.result_type === "penalties_home" ||
            finalMatch.result_type === "penalties_away")))
    ) {
      championTeamId =
        finalMatch.id === 80 && finalMatch.result_type === "penalties_home"
          ? finalMatch.home_team_id
          : finalMatch.id === 80 && finalMatch.result_type === "penalties_away"
            ? finalMatch.away_team_id
            : finalMatch.home_score > finalMatch.away_score
              ? finalMatch.home_team_id
              : finalMatch.away_team_id;
    }
  }

  function promotionTeamName(
    teamId: number | null,
    fallback: string
  ): string {
    return teamId === null
      ? fallback
      : teamsById.get(teamId)?.name || fallback;
  }

  function PromotionTeamCell({
    teamId,
    fallback,
  }: {
    teamId: number | null;
    fallback: string;
  }) {
    const team = teamId === null ? undefined : teamsById.get(teamId);

    return (
      <div className="flex items-center gap-3">
        {team?.crest_url ? (
          <img
            src={team.crest_url}
            alt={`${team.name} crest`}
            className="h-8 w-8 shrink-0 object-contain"
            loading="lazy"
          />
        ) : (
          <div className="h-8 w-8 shrink-0 rounded-full bg-slate-100" aria-hidden="true" />
        )}
        <span>{team?.name || fallback}</span>
      </div>
    );
  }

  function promotionMatchStatus(match: Match): string {
    if (
      match.status === "finished" &&
      match.home_score !== null &&
      match.away_score !== null
    ) {
      if (match.id === 80 && match.result_type === "penalties_home") {
        return `${teamsById.get(match.home_team_id!)?.name || "Home team"} won on penalties`;
      }
      if (match.id === 80 && match.result_type === "penalties_away") {
        return `${teamsById.get(match.away_team_id!)?.name || "Away team"} won on penalties`;
      }
      return "Full time";
    }
    return match.status || "Scheduled";
  }

  const standingsTables = isSsaFirstDivision
    ? [
        ...regularStandingsTables,
        ...(bottomLeagueMatches.length > 0
          ? [{
              group: "Bottom League",
              table: calculateTable(bottomLeagueMatches),
            }]
          : []),
      ]
    : regularStandingsTables;

  const finishedMatches = allMatches.filter(
    (match) =>
      match.status === "finished" &&
      match.home_score !== null &&
      match.away_score !== null
  );

  const matchIds = finishedMatches.map((match) => match.id);

  const { data: goalEvents } = matchIds.length
    ? await supabase
        .from("match_events")
        .select("match_id, team_id, player_id, player_name_raw, type")
        .in("match_id", matchIds)
    : { data: [] };

  const playerIds = [
    ...new Set(
      (goalEvents || [])
        .filter(
          (event: any) =>
            event.type?.toLowerCase() === "goal" &&
            event.player_id !== null
        )
        .map((event: any) => event.player_id)
    ),
  ];

  const { data: scorerPlayers } = playerIds.length
    ? await supabase
        .from("players")
        .select("id, name, team_id, photo_url")
        .in("id", playerIds)
    : { data: [] };

  const playerMap = new Map(
    (scorerPlayers || []).map((player: any) => [
      player.id,
      player,
    ])
  );

  const scorerMap = new Map<
    string,
    {
      name: string;
      teamId: number | null;
      goals: number;
      photoUrl: string | null;
    }
  >();

  (goalEvents || [])
    .filter(
      (event: any) =>
        event.type?.toLowerCase() === "goal" &&
        event.player_id !== null
    )
    .forEach((event: any) => {
      const key = String(event.player_id);
      const existing = scorerMap.get(key);

      if (existing) {
        existing.goals += 1;
      } else {
        const player = playerMap.get(event.player_id);

        scorerMap.set(key, {
          name:
            player?.name ||
            event.player_name_raw ||
            "Unknown Player",
          teamId:
            event.team_id ??
            player?.team_id ??
            null,
          goals: 1,
          photoUrl: player?.photo_url || null,
        });
      }
    });

  const scorers = [...scorerMap.values()]
    .sort(
      (a, b) =>
        b.goals - a.goals ||
        a.name.localeCompare(b.name)
    )
    .slice(0, 20);

  return (
    <>
      <Header />

      <main className="min-h-screen bg-sky-50">
        <section className="border-b border-sky-100 bg-white">
          <div className="mx-auto max-w-7xl px-5 py-10 sm:py-14">
            <Link
              href={`/competitions/${encodeURIComponent(
                competition
              )}/${encodeURIComponent(season)}`}
              className="text-xs font-black uppercase tracking-widest text-sky-600 hover:text-sky-800"
            >
              ← {competition} · {season}
            </Link>

            <p className="mt-6 text-xs font-black uppercase tracking-[0.2em] text-sky-600">
              Standings
            </p>

            <h1 className="mt-2 text-4xl font-black tracking-tight text-slate-900 sm:text-5xl">
              Table
            </h1>

            <p className="mt-2 text-sm text-slate-500">
              {competition} · {season}
            </p>
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-5 py-8 sm:py-12">
          <div className="space-y-8">
            {standingsTables.map(({ group, table }) => (
              <div key={group || "overall"}>
                {group && (
                  <div className="mb-4">
                    <h2 className="text-2xl font-black tracking-tight text-slate-900">
                      {group}
                    </h2>
                  </div>
                )}

                {isSsaFirstDivision && group === "Bottom League" && (
                  <p className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-900">
                    This table counts Bottom League fixtures only. The bottom
                    two teams are relegated when the league is complete.
                    {bottomLeagueComplete
                      ? " Final relegation positions are shown below."
                      : " Relegation positions remain provisional."}
                  </p>
                )}

                <div className="overflow-hidden rounded-2xl border border-sky-100 bg-white shadow-sm">
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[720px] border-collapse">
                      <thead>
                        <tr className="bg-sky-50 text-left">
                          <th className="px-4 py-4 text-xs font-black uppercase tracking-wider text-slate-500">
                            Pos
                          </th>
                          <th className="px-4 py-4 text-xs font-black uppercase tracking-wider text-slate-500">
                            Team
                          </th>
                          <th className="px-4 py-4 text-center text-xs font-black uppercase tracking-wider text-slate-500">
                            P
                          </th>
                          <th className="px-4 py-4 text-center text-xs font-black uppercase tracking-wider text-slate-500">
                            W
                          </th>
                          <th className="px-4 py-4 text-center text-xs font-black uppercase tracking-wider text-slate-500">
                            D
                          </th>
                          <th className="px-4 py-4 text-center text-xs font-black uppercase tracking-wider text-slate-500">
                            L
                          </th>
                          <th className="px-4 py-4 text-center text-xs font-black uppercase tracking-wider text-slate-500">
                            GF
                          </th>
                          <th className="px-4 py-4 text-center text-xs font-black uppercase tracking-wider text-slate-500">
                            GA
                          </th>
                          <th className="px-4 py-4 text-center text-xs font-black uppercase tracking-wider text-slate-500">
                            GD
                          </th>
                          <th className="px-4 py-4 text-center text-xs font-black uppercase tracking-wider text-slate-500">
                            Pts
                          </th>
                        </tr>
                      </thead>

                      <tbody>
                        {table.map((row, index) => {
                          const gd =
                            row.goalsFor - row.goalsAgainst;

                          return (
                            <tr
                              key={row.team.id}
                              className="border-t border-slate-100"
                            >
                              <td className="px-4 py-4 text-sm font-black text-slate-500">
                                {index + 1}
                              </td>

                              <td className="px-4 py-4">
                                <div className="flex items-center gap-3">
                                  {row.team.crest_url ? (
                                    <img
                                      src={row.team.crest_url}
                                      alt=""
                                      className="h-8 w-8 object-contain"
                                    />
                                  ) : (
                                    <div className="h-8 w-8 rounded-full bg-slate-100" />
                                  )}

                                  <span className="font-black text-slate-900">
                                    {row.team.name}
                                    {isSsaFirstDivision &&
                                      group === "Bottom League" &&
                                      index >= table.length - 2 && (
                                        <span className="ml-2 inline-block rounded-full bg-amber-100 px-2 py-1 text-[10px] font-black uppercase tracking-wide text-amber-800">
                                          {bottomLeagueComplete ? "Relegated" : "Relegation zone"}
                                        </span>
                                      )}
                                  </span>
                                </div>
                              </td>

                              <td className="px-4 py-4 text-center text-sm font-bold text-slate-700">
                                {row.played}
                              </td>
                              <td className="px-4 py-4 text-center text-sm font-bold text-slate-700">
                                {row.wins}
                              </td>
                              <td className="px-4 py-4 text-center text-sm font-bold text-slate-700">
                                {row.draws}
                              </td>
                              <td className="px-4 py-4 text-center text-sm font-bold text-slate-700">
                                {row.losses}
                              </td>
                              <td className="px-4 py-4 text-center text-sm font-bold text-slate-700">
                                {row.goalsFor}
                              </td>
                              <td className="px-4 py-4 text-center text-sm font-bold text-slate-700">
                                {row.goalsAgainst}
                              </td>
                              <td className="px-4 py-4 text-center text-sm font-bold text-slate-700">
                                {gd > 0 ? `+${gd}` : gd}
                              </td>
                              <td className="px-4 py-4 text-center text-base font-black text-sky-700">
                                {row.points}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {isSsaSecondDivision2026 && (
          <section className="mx-auto max-w-7xl px-5 pb-12">
            <div className="rounded-3xl border border-sky-100 bg-white p-5 shadow-sm sm:p-8">
              <p className="text-xs font-black uppercase tracking-[0.2em] text-sky-600">
                SSA Second Division 2026
              </p>
              <h2 className="mt-2 text-2xl font-black tracking-tight text-slate-900 sm:text-3xl">
                Knockout Play-offs
              </h2>
              <p className="mt-2 text-sm text-slate-600">
                Teams advance through the quarter-finals and semi-finals to the final.
              </p>

              <div className="mt-6 grid gap-8 lg:grid-cols-3">
                <div>
                  <h3 className="mb-4 text-lg font-black text-slate-900">Quarter-finals</h3>
                  <div className="space-y-4">
                    {secondDivisionQuarterfinals.map((match, index) => (
                      <div key={match.id} className="rounded-2xl border border-sky-100 bg-sky-50/40 p-4">
                        <p className="mb-3 text-xs font-black uppercase tracking-wider text-sky-600">
                          Quarter-final {index + 1}
                        </p>
                        <div className="flex items-center justify-between gap-3 text-sm font-bold text-slate-900">
                          <div className="min-w-0 flex-1">
                            <PromotionTeamCell teamId={match.home_team_id} fallback="TBD" />
                          </div>
                          <span className="shrink-0 font-black text-sky-700">
                            {match.home_score !== null && match.away_score !== null
                              ? `${match.home_score} – ${match.away_score}`
                              : "VS"}
                          </span>
                          <div className="min-w-0 flex-1 text-right">
                            <PromotionTeamCell teamId={match.away_team_id} fallback="TBD" />
                          </div>
                        </div>
                        <p className="mt-3 text-center text-xs font-bold text-slate-500">
                          {match.status || "Scheduled"}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <h3 className="mb-4 text-lg font-black text-slate-900">Semi-finals</h3>
                  <div className="space-y-4">
                    {secondDivisionSemifinals.map((match, index) => (
                      <div key={match.id} className="rounded-2xl border border-sky-100 bg-sky-50/40 p-4">
                        <p className="mb-3 text-xs font-black uppercase tracking-wider text-sky-600">
                          Semi-final {index + 1}
                        </p>
                        <div className="flex items-center justify-between gap-3 text-sm font-bold text-slate-900">
                          <div className="min-w-0 flex-1">
                            <PromotionTeamCell teamId={match.home_team_id} fallback="TBD" />
                          </div>
                          <span className="shrink-0 font-black text-sky-700">
                            {match.home_score !== null && match.away_score !== null
                              ? `${match.home_score} – ${match.away_score}`
                              : "VS"}
                          </span>
                          <div className="min-w-0 flex-1 text-right">
                            <PromotionTeamCell teamId={match.away_team_id} fallback="TBD" />
                          </div>
                        </div>
                        <p className="mt-3 text-center text-xs font-bold text-slate-500">
                          {match.status || "Scheduled"}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <h3 className="mb-4 text-lg font-black text-slate-900">Final</h3>
                  {secondDivisionFinal ? (
                    <div className="rounded-2xl border border-amber-200 bg-amber-50/40 p-4">
                      <div className="flex items-center justify-between gap-3 text-sm font-bold text-slate-900">
                        <div className="min-w-0 flex-1">
                          <PromotionTeamCell teamId={secondDivisionFinal.home_team_id} fallback="TBD" />
                        </div>
                        <span className="shrink-0 font-black text-amber-700">
                          {secondDivisionFinal.home_score !== null && secondDivisionFinal.away_score !== null
                            ? `${secondDivisionFinal.home_score} – ${secondDivisionFinal.away_score}`
                            : "VS"}
                        </span>
                        <div className="min-w-0 flex-1 text-right">
                          <PromotionTeamCell teamId={secondDivisionFinal.away_team_id} fallback="TBD" />
                        </div>
                      </div>
                      <p className="mt-3 text-center text-xs font-bold text-slate-500">
                        {secondDivisionFinal.status || "Scheduled"}
                      </p>
                      {secondDivisionFinal.status === "finished" &&
                        secondDivisionFinal.home_score !== null &&
                        secondDivisionFinal.away_score !== null &&
                        secondDivisionFinal.home_score !== secondDivisionFinal.away_score && (
                          <div className="mt-4 rounded-xl border border-amber-200 bg-amber-100 p-3 text-center">
                            <p className="text-xs font-black uppercase tracking-wider text-amber-800">Champions</p>
                            <p className="mt-1 text-lg font-black text-slate-900">
                              {secondDivisionFinal.home_score > secondDivisionFinal.away_score
                                ? teamsById.get(secondDivisionFinal.home_team_id!)?.name
                                : teamsById.get(secondDivisionFinal.away_team_id!)?.name}
                            </p>
                          </div>
                        )}
                    </div>
                  ) : (
                    <p className="rounded-2xl border border-sky-100 bg-sky-50/40 p-4 text-sm text-slate-500">
                      Final fixture not available.
                    </p>
                  )}
                </div>
              </div>
            </div>
          </section>
        )}

        {isSsaChampionCup2026 && championCupSemiFinals.length > 0 && (
          <section className="mx-auto max-w-7xl px-5 pb-12">
            <div className="rounded-3xl border border-sky-100 bg-white p-5 shadow-sm sm:p-8">
              <p className="text-xs font-black uppercase tracking-[0.2em] text-sky-600">
                SSA Champion Cup 2026
              </p>
              <h2 className="mt-2 text-2xl font-black tracking-tight text-slate-900 sm:text-3xl">
                Semi-finals
              </h2>

              <div className="mt-6 grid gap-4 md:grid-cols-2">
                {championCupSemiFinals.map((match, index) => (
                  <div
                    key={match.id}
                    className="rounded-2xl border border-sky-100 bg-sky-50/50 p-5"
                  >
                    <p className="mb-4 text-xs font-black uppercase tracking-wider text-sky-600">
                      Semi-final {index + 1}
                    </p>

                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0 flex-1 font-bold text-slate-900">
                        <PromotionTeamCell
                          teamId={match.home_team_id}
                          fallback="TBD"
                        />
                      </div>
                      <span className="shrink-0 text-lg font-black text-sky-700">
                        {match.home_score !== null && match.away_score !== null
                          ? `${match.home_score} – ${match.away_score}`
                          : "VS"}
                      </span>
                      <div className="min-w-0 flex-1 text-right font-bold text-slate-900">
                        <PromotionTeamCell
                          teamId={match.away_team_id}
                          fallback="TBD"
                        />
                      </div>
                    </div>

                    <p className="mt-4 text-center text-xs font-bold text-slate-500">
                      {promotionMatchStatus(match)}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        {isSsaChampionCup2026 && championCupFinal && (
          <section className="mx-auto max-w-7xl px-5 pb-12">
            <div className="mx-auto max-w-3xl rounded-3xl border border-amber-200 bg-white p-5 shadow-sm sm:p-8">
              <p className="text-center text-xs font-black uppercase tracking-[0.2em] text-amber-600">
                SSA Champion Cup 2026
              </p>
              <h2 className="mt-2 text-center text-2xl font-black tracking-tight text-slate-900 sm:text-3xl">
                Final
              </h2>

              <div className="mt-6 flex items-center justify-between gap-3 rounded-2xl bg-amber-50/60 p-5">
                <div className="min-w-0 flex-1 font-bold text-slate-900">
                  <PromotionTeamCell
                    teamId={championCupFinal.home_team_id}
                    fallback="TBD"
                  />
                </div>
                <span className="shrink-0 text-xl font-black text-amber-700">
                  {championCupFinal.home_score !== null &&
                  championCupFinal.away_score !== null
                    ? `${championCupFinal.home_score} – ${championCupFinal.away_score}`
                    : "VS"}
                </span>
                <div className="min-w-0 flex-1 text-right font-bold text-slate-900">
                  <PromotionTeamCell
                    teamId={championCupFinal.away_team_id}
                    fallback="TBD"
                  />
                </div>
              </div>

              <p className="mt-4 text-center text-xs font-bold text-slate-500">
                {promotionMatchStatus(championCupFinal)}
              </p>
            </div>
          </section>
        )}

        {isSsaFirstDivision && semiFinals.length > 0 && (
          <section className="mx-auto max-w-7xl px-5 pb-12">
            <div className="rounded-3xl border border-sky-100 bg-white p-5 shadow-sm sm:p-8">
              <p className="text-xs font-black uppercase tracking-[0.2em] text-sky-600">
                SSA First Division
              </p>
              <h2 className="mt-2 text-2xl font-black tracking-tight text-slate-900 sm:text-3xl">
                Promotion Race &amp; Champions
              </h2>
              <p className="mt-3 max-w-3xl text-sm leading-6 text-slate-600">
                Both semi-final winners earn promotion. Both finalists are promoted;
                the final winner is crowned SSA First Division champion.
              </p>

              <div className="mt-6 overflow-x-auto rounded-2xl border border-sky-100">
                <table className="w-full min-w-[620px] border-collapse">
                  <thead>
                    <tr className="bg-sky-50 text-left">
                      {["Stage", "Home team", "Score", "Away team", "Status"].map((heading) => (
                        <th key={heading} className="px-4 py-3 text-xs font-black uppercase tracking-wider text-slate-500">
                          {heading}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {semiFinals.map((match, index) => (
                      <tr key={match.id} className="border-t border-slate-100">
                        <td className="px-4 py-4 text-sm font-black text-slate-700">
                          Semi-final {index + 1}
                        </td>
                        <td className="px-4 py-4 text-sm font-bold text-slate-900">
                          <PromotionTeamCell teamId={match.home_team_id} fallback="TBD" />
                        </td>
                        <td className="px-4 py-4 text-sm font-black text-sky-700">
                          {match.home_score !== null && match.away_score !== null
                            ? `${match.home_score} – ${match.away_score}`
                            : "vs"}
                        </td>
                        <td className="px-4 py-4 text-sm font-bold text-slate-900">
                          <PromotionTeamCell teamId={match.away_team_id} fallback="TBD" />
                        </td>
                        <td className="px-4 py-4 text-xs font-bold text-slate-500">
                          {promotionMatchStatus(match)}
                        </td>
                      </tr>
                    ))}
                    {finalMatch && (
                      <tr key={finalMatch.id} className="border-t-2 border-sky-100 bg-amber-50/50">
                        <td className="px-4 py-4 text-sm font-black text-amber-800">
                          Final
                        </td>
                        <td className="px-4 py-4 text-sm font-bold text-slate-900">
                          <PromotionTeamCell teamId={finalMatch.home_team_id} fallback="Winner of Semi-final 1" />
                        </td>
                        <td className="px-4 py-4 text-sm font-black text-sky-700">
                          {finalMatch.home_score !== null && finalMatch.away_score !== null
                            ? `${finalMatch.home_score} – ${finalMatch.away_score}`
                            : "vs"}
                        </td>
                        <td className="px-4 py-4 text-sm font-bold text-slate-900">
                          <PromotionTeamCell teamId={finalMatch.away_team_id} fallback="Winner of Semi-final 2" />
                        </td>
                        <td className="px-4 py-4 text-xs font-bold text-slate-500">
                          {championTeamId !== null
                            ? finalMatch.id === 80 && finalMatch.result_type === "penalties_home"
                              ? `${teamsById.get(championTeamId)?.name || "Mawkhar"} won on penalties`
                              : "Champion decided"
                            : promotionMatchStatus(finalMatch)}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

            </div>
          </section>
        )}

        {isSpl2023 && spl2023PlayoffMatches.length > 0 && (
          <section className="mx-auto max-w-7xl px-5 pb-12">
            <div className="rounded-3xl border border-sky-100 bg-white p-5 shadow-sm sm:p-8">
              <p className="text-xs font-black uppercase tracking-[0.2em] text-sky-600">
                Shillong Premier League 2023
              </p>
              <h2 className="mt-2 text-2xl font-black tracking-tight text-slate-900 sm:text-3xl">
                Knockout Play-offs
              </h2>

              <div className="mt-6 grid gap-4 md:grid-cols-2">
                {spl2023SemiFinals.map((match, index) => (
                  <div key={match.id} className="rounded-2xl border border-sky-100 bg-sky-50/50 p-5">
                    <p className="mb-4 text-xs font-black uppercase tracking-wider text-sky-600">
                      Semi-final {index + 1}
                    </p>
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0 flex-1 font-bold text-slate-900">
                        <PromotionTeamCell teamId={match.home_team_id} fallback="TBD" />
                      </div>
                      <span className="shrink-0 text-lg font-black text-sky-700">
                        {match.home_score !== null && match.away_score !== null
                          ? `${match.home_score} – ${match.away_score}`
                          : "VS"}
                      </span>
                      <div className="min-w-0 flex-1 text-right font-bold text-slate-900">
                        <PromotionTeamCell teamId={match.away_team_id} fallback="TBD" />
                      </div>
                    </div>
                    <p className="mt-4 text-center text-xs font-bold text-slate-500">
                      {promotionMatchStatus(match)}
                    </p>
                  </div>
                ))}
              </div>

              {spl2023Final && (
                <div className="mx-auto mt-6 max-w-2xl rounded-2xl border border-amber-200 bg-amber-50/40 p-5">
                  <p className="mb-4 text-center text-xs font-black uppercase tracking-wider text-amber-700">
                    Final
                  </p>
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0 flex-1 font-bold text-slate-900">
                      <PromotionTeamCell teamId={spl2023Final.home_team_id} fallback="TBD" />
                    </div>
                    <span className="shrink-0 text-xl font-black text-amber-700">
                      {spl2023Final.home_score !== null && spl2023Final.away_score !== null
                        ? `${spl2023Final.home_score} – ${spl2023Final.away_score}`
                        : "VS"}
                    </span>
                    <div className="min-w-0 flex-1 text-right font-bold text-slate-900">
                      <PromotionTeamCell teamId={spl2023Final.away_team_id} fallback="TBD" />
                    </div>
                  </div>
                  <p className="mt-4 text-center text-xs font-bold text-slate-500">
                    {promotionMatchStatus(spl2023Final)}
                  </p>
                  {spl2023Final.status === "finished" &&
                    spl2023Final.home_score !== null &&
                    spl2023Final.away_score !== null &&
                    spl2023Final.home_score !== spl2023Final.away_score && (
                      <div className="mt-4 rounded-xl border border-amber-200 bg-amber-100 p-3 text-center">
                        <p className="text-xs font-black uppercase tracking-wider text-amber-800">
                          Champions
                        </p>
                        <p className="mt-1 text-lg font-black text-slate-900">
                          {spl2023Final.home_score > spl2023Final.away_score
                            ? teamsById.get(spl2023Final.home_team_id!)?.name
                            : teamsById.get(spl2023Final.away_team_id!)?.name}
                        </p>
                      </div>
                    )}
                </div>
              )}
            </div>
          </section>
        )}

        <section className="mx-auto max-w-7xl px-5 pb-12">
          <div className="mb-5">
            <p className="text-xs font-black uppercase tracking-[0.2em] text-sky-600">
              Scorers
            </p>
            <h2 className="mt-1 text-2xl font-black tracking-tight text-slate-900 sm:text-3xl">
              Top Scorers
            </h2>
          </div>

          <div className="overflow-hidden rounded-2xl border border-sky-100 bg-white shadow-sm">
            {scorers.length > 0 ? (
              <div className="divide-y divide-slate-100">
                {scorers.map((scorer, index) => {
                  const team = allTeams.find(
                    (item) => item.id === scorer.teamId
                  );

                  return (
                    <div
                      key={index}
                      className="flex items-center gap-4 px-4 py-4 sm:px-6"
                    >
                      <span className="w-6 text-sm font-black text-slate-400">
                        {index + 1}
                      </span>

                      {scorer.photoUrl ? (
                        <img
                          src={scorer.photoUrl}
                          alt={scorer.name}
                          className="h-11 w-11 shrink-0 rounded-full object-cover"
                        />
                      ) : (
                        <div className="h-11 w-11 shrink-0 rounded-full bg-slate-100" />
                      )}

                      <div className="min-w-0 flex-1">
                        <p className="truncate font-black text-slate-900">
                          {scorer.name}
                        </p>
                        <p className="mt-0.5 text-xs font-bold text-slate-400">
                          {team?.short_name || team?.name || "Unknown team"}
                        </p>
                      </div>

                      <div className="text-right">
                        <p className="text-xl font-black text-sky-700">
                          {scorer.goals}
                        </p>
                        <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                          {scorer.goals === 1 ? "Goal" : "Goals"}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="p-8 text-sm font-bold text-slate-500">
                No scorer data available yet.
              </p>
            )}
          </div>
        </section>
      </main>
    </>
  );
}
