import { db } from "../prisma/db";
import { getCatalogFile } from "../../app/src/shared/catalog";
import { isUniqueViolation } from "./orders";

export async function listUserFavoriteIds(userId: string): Promise<Array<string>> {
    const rows = await db.orm.public.Favorite.where({ userId }).all();
    return rows.map((row) => row.fileId);
}

export async function addUserFavorite(
    userId: string,
    fileId: string,
): Promise<"ok" | "invalid-file"> {
    if (!getCatalogFile(fileId)) {
        return "invalid-file";
    }
    try {
        await db.orm.public.Favorite.create({ userId, fileId });
    } catch (error) {
        if (!isUniqueViolation(error)) {
            throw error;
        }
    }
    return "ok";
}

export async function removeUserFavorite(userId: string, fileId: string): Promise<void> {
    await db.orm.public.Favorite.where({ userId, fileId }).deleteAll();
}
