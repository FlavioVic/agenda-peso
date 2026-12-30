import { expect, it } from "vitest";
import { findLink, grantUnlock, issueLink, isUnlocked, adjustLinks } from "@/application/access";
import type { Repositories } from "@/application/ports";
import { instantOf } from "@/domain/scheduling/time";
import { tokenService } from "@/infrastructure/security/token-service";
import { bookVisit, createClock } from "../../unit/security/world";
import { prepareTestDatabase } from "../repositories/database";

const database = prepareTestDatabase();

it("remarcar estica o link que vale e não ressuscita o vencido (S07)", async () => {
  const { unitOfWork } = await database.createPractice();
  const clock = createClock();
  const deps = { tokens: tokenService, clock };
  const visit = await unitOfWork.run(bookVisit);
  const [june10, june11] = ["2027-06-10", "2027-06-11"].map((day) => ({ ...visit, day }));
  const openLink = async (repositories: Repositories, appointment = visit) => {
    const link = await issueLink(repositories, deps, appointment, "booking");
    return { link, unlock: await grantUnlock(repositories, deps, appointment, { ...link, createdBy: "booking" }) };
  };

  const lost = await unitOfWork.run((repositories) => openLink(repositories));
  clock.set(instantOf({ day: "2027-06-01", start: 0 }));
  const renewed = await unitOfWork.run((repositories) => openLink(repositories, june10));
  await unitOfWork.run((repositories) => adjustLinks(repositories, deps, june11!));

  clock.set(instantOf({ day: june11!.day, start: visit.start - 1 }));
  const works = ({ link, unlock }: typeof lost) =>
    unitOfWork.run(async (repositories) => [
      (await findLink(repositories, deps, link.token)) !== null,
      await isUnlocked(repositories, deps, link, unlock.token),
    ]);
  expect(await works(lost)).toEqual([false, false]);
  expect(await works(renewed)).toEqual([true, true]);
});
