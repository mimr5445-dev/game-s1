package com.studio04.film

import android.content.ContentProvider
import android.content.ContentValues
import android.database.Cursor
import android.database.MatrixCursor
import android.net.Uri
import android.os.ParcelFileDescriptor
import android.provider.OpenableColumns
import java.io.File
import java.io.FileNotFoundException

/** Lets Android's installer read a downloaded version, and nothing else. */
class ApkProvider : ContentProvider() {
    private fun file(uri: Uri): File {
        val name = uri.lastPathSegment ?: throw FileNotFoundException()
        if (!Regex("\\d+\\.\\d+\\.\\d+\\.apk").matches(name)) throw FileNotFoundException(name)
        return File(File(context!!.filesDir, DIR), name)
    }

    override fun onCreate() = true
    override fun getType(uri: Uri) = TYPE
    override fun openFile(uri: Uri, mode: String): ParcelFileDescriptor = ParcelFileDescriptor.open(file(uri), ParcelFileDescriptor.MODE_READ_ONLY)
    override fun query(uri: Uri, columns: Array<String>?, where: String?, args: Array<String>?, order: String?): Cursor {
        val f = file(uri)
        val all = mapOf(OpenableColumns.DISPLAY_NAME to f.name as Any, OpenableColumns.SIZE to f.length() as Any)
        val names = (columns ?: all.keys.toTypedArray()).filter { it in all }
        return MatrixCursor(names.toTypedArray()).apply { addRow(names.map { all[it] }) }
    }
    override fun insert(uri: Uri, values: ContentValues?): Uri? = null
    override fun update(uri: Uri, values: ContentValues?, where: String?, args: Array<String>?) = 0
    override fun delete(uri: Uri, where: String?, args: Array<String>?) = 0

    companion object {
        const val DIR = "update"
        const val TYPE = "application/vnd.android.package-archive"
        fun uri(name: String): Uri = Uri.parse("content://com.studio04.film.update/$name")
    }
}
