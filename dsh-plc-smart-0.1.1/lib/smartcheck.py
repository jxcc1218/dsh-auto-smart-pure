#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
smartcheck.py - read-only semantic validator for Siemens STEP 7-Micro/WIN SMART
                project files (*.smart).

WHY THIS EXISTS
---------------
A .smart file is a zlib-compressed object graph produced by the Micro/WIN SMART
IDE.  Two builds of the *same* logical project are byte-different (the image
embeds heap pointers and a random GUID), so md5/sha equality is useless for
regression testing.  The only stable things are the *semantic* structures
described below, which this module parses without ever writing to the file.

CONTAINER (verified against 190+ sample files)
----------------------------------------------
  DEM family:  0x00 = "DEM\\0"
               0x04 = "R01.00.00.00"   (60 bytes, zero padded)
               0x40 = uint32 LE        = inflated length
               0x44 = zlib stream      (deflate, wbits=15, single stream)
  SH3 family:  0x00 = "SH3\\0"
               0x04 = "R02.04.00.00"
               0x40 = uint32 LE        = 0 ALWAYS (do not trust it)
               0x6C = uint32 LE        = inflated length   <-- real length
               0x70 = zlib stream
  zlib.decompress(blob[off:]) succeeds with unused_data == b"" (one stream,
  no checksum beyond zlib's own, no encryption).

INFLATED BODY - HIGH LEVEL LAYOUT (offsets are NOT fixed, treat as a guide)
---------------------------------------------------------------------------
  0x0000 .. ~0x05A0   project header.  Contains, in order and with 2-byte
                      length prefixes: application version ("4.0.0.46"),
                      project name, a printer name, a handful of variable
                      length fields and a LOT of zero padding.  Field offsets
                      shift with the project name / printer string, so this
                      region must be scanned, never indexed.
  ~0x05A0 ..          internal schema versions "V01.00.00_00.00.00.00" and
                      "V02.08.00_00.00.00.00" (SH3 family only), then
                      "%[PROJECT], %[OBJECT]" / "%[PAGE]" placeholders.
  POU body region     one record per program block.  Encoding is NOT uniform:
                      a block with a default title looks like
                          0b 00 | 04 00 "MAIN" 00 | 3d 00 | 20 0d 0a | text
                      a block with an empty title looks like
                          0d 00 | 04 00 "MAIN" 00 | 00 00 00 00
                      and a freshly inserted block can look like
                          05 | "SBR_0" | 01 02 00 ff ff ...
                      => POU names appear a variable number of times here and
                         MUST NOT be counted (o_multi.smart contains "SBR_0"
                         three times but only one SBR_0 exists).
  data object region  one record per DATA OBJECT (data block or HMI data page).
                      See "DB / DATA OBJECT" below.  A file with no data
                      object at all has NO section head here.
  "POU Symbols" table the authoritative POU directory.  See "POU TABLE".
  CPU model + version "CPU ST40        R" followed by "V01.00.00_00.00.00.00".
  GUID                "se_" + 32 lowercase hex, e.g.
                      se_f9cc3cafaec144b4abef8d22855ccd44   (not always present)
  system library      ~40 KB of constant symbol names (PID0_INIT ... PID_EXE,
                      EXTERN_RESET0..5, DIR_CHANGE0..5, COUNT_EQ0..5,
                      SHIFT+F1..F8, S_F1.., NET_EXE ...).  Byte-identical in
                      every project; useless for validation.
  tail                five 260-byte (0x104) records plus a zero-length record.

POU TABLE  (the reliable way to answer "does POU X exist?")
-----------------------------------------------------------
  anchor : the ASCII label "POU Symbols" followed by zero padding
  header : ff ff ff ff | uint32 LE count  n
  record : 02 00 | uint16 LE len | name bytes | 00 | 01 02 00 | uint16 LE type
           type 8 = MAIN (program block), 4 = SBR_x (subroutine),
                2 = INT_x (interrupt)
  order  : subroutines / interrupts in creation order, MAIN last.
  names  : ASCII or GBK (a Chinese block name is legal, e.g. 程序块 / 初始化).
  The table is followed by a *different* table starting with
  02 00 04 00 "CHT1" 00 - the chart directory - which must NOT be counted.
  Verified: every sample file that has the table parses with
  count == number of records (174/174); the files without it have no POU
  directory at all (a stripped/odd build, e.g. mm.smart).

  Why the count field matters: the record signature alone also matches random
  GBK label runs, so the parser reads exactly n records after the header and
  then stops.  Never scan the whole body for the record signature.

DB / DATA OBJECT  (how "does DB X exist?" is answered, and how far it holds)
---------------------------------------------------------------------------
  The data-object region holds *all* named data objects of the project: data
  blocks (USER1 / DB1 / DB2 / DB3 / AIDB) AND HMI data pages (页面_1,
  参数设定, 编号, ...).

  section head : 4b 00 00 00 | 02 | <n> 00 | <7 or 8> 88 13 00 00 | 00 00 01 00
                 n = number of data objects in the whole file
                 the byte after "02 <n> 00" is 0x08 in the SH3 family and
                 0x07 in the DEM family -- hence the wildcard below.  (An
                 earlier revision hard-coded 08 and the fixed distance
                 "name - 31"; that silently returned zero objects for every
                 DEM file, including D:/smart200/template.smart.)
  name record  : <tag u16> | uint16 LE len | name bytes | 00
                 tag is 0x05 in the SH3 family, 0x02 or 0x03 in the DEM
                 family, so the tag MUST NOT be used as a type discriminator.
  enumeration  : from the section head, take the first n name records whose
                 declared length matches the name.  Verified on 165 files that
                 have a section head: parsed count == n in 165/165.

  A file without a section head has zero data objects.  Such files may still
  contain a "USER1" string early in the body - that is the *default DB
  placeholder*, not an object, and it is why a naive "grep USER1" over-reports.

  DB vs HMI DATA PAGE - the honest answer:
  ----------------------------------------
  Structurally they are the SAME object type.  There is no type byte, no flag
  word and no separate table; the name is the only reliable discriminator.
  Measured over 203 objects in the sample corpus the two name sets are fully
  disjoint ({USER1, DB1, DB2, DB3, AIDB} vs {页面_1, 参数设定, 编号}) and no
  file ever contains both, so "kind" here is a *name-convention* judgement
  backed by weak evidence flags (see classify_data_object).  Byte-level
  heuristics were tried and are NOT exact:
    "DATA BLOCK COMMENTS" title  -> 122/165 DBs, 0/38 pages   (misses DBs
                                    whose title was edited or is Chinese)
    "00 30 00 00" in the body    -> 128/165 DBs, 0/38 pages
    "06 00 00 00 02 01 00"       ->  39/165 DBs, 0/38 pages
    "06 00 00 00 02 00 00"       ->  36/38 pages, 3/165 DBs
  The evidence is reported per object so a caller can see *why* a guess was
  made, but do not treat kind == "page" as proof that a DB is absent.

  WHAT IS *NOT* RELIABLE (do not build logic on these)
  ---------------------------------------------------
  * byte offset of anything in the first 0x5A0 bytes (varies with project
    name / printer name)
  * number of occurrences of a POU name (a block body may repeat its name)
  * block body headers (0b 00 / 0d 00 / 05 <name> - three different encodings)
  * "ff ff ff ff 05 00 00 00" - a constant table with n==5 in every file,
    present even when the project has no data block.  NOT a DB counter.
  * bare "4b 00 00 00" - every data object starts with it, including pages,
    and so do non-object records (4b 00 00 00 0n 00 01 02 03 01 02 00)
  * the name-record tag byte (02 / 03 / 05 - differs per container family)
  * md5/sha of the container - two builds of one project differ
  * the 0x40 length field of an SH3 container - it is always 0

WHAT THIS MODULE CAN AND CANNOT ANSWER
--------------------------------------
  can : does block X exist, what type is it, what is the CPU model / app
        version / project name / GUID, is the container intact (declared vs
        inflated length), which named data objects does the project carry.
  cannot: prove a data object is a DB rather than an HMI page, prove semantic
        equivalence of two builds, decode the instruction graph, or validate
        that the program logic is correct.
"""

from __future__ import annotations

import argparse
import os
import re
import struct
import sys
import zlib

__all__ = [
    "parse",
    "scan",
    "classify_data_object",
    "SmartFormatError",
    "main",
]

# --------------------------------------------------------------------------
# container
# --------------------------------------------------------------------------

MAGIC_DEM = b"DEM\x00"
MAGIC_SH3 = b"SH3\x00"

#: zlib stream start offset per container family
Z_OFFSET = {MAGIC_DEM: 0x44, MAGIC_SH3: 0x70}
#: offset of the uint32 LE "inflated length" per container family.
#: (SH3 puts 0 at 0x40 and the real length at 0x6C - verified.)
LEN_OFFSET = {MAGIC_DEM: 0x40, MAGIC_SH3: 0x6C}


class SmartFormatError(ValueError):
    """Raised when a file is not a .smart container we can inflate."""


def parse(path):
    """Open a .smart container and return its structural summary.

    Returns a dict:
        {
          "path":     str,
          "magic":    "DEM" | "SH3" | "<unknown>",
          "header":   version banner at 0x04, NUL stripped (e.g. "R01.00.00.00"),
          "raw_len":  length the container claims for the inflated body
                      (uint32 LE at 0x40 for DEM, 0x6C for SH3; None if the
                      field is absent or zero),
          "z_offset": offset of the zlib stream that was actually used,
          "data":     the inflated bytes,
        }

    Never modifies the file.  Raises SmartFormatError if no zlib stream can be
    inflated from the container.
    """
    with open(path, "rb") as fh:
        blob = fh.read()

    if not blob:
        raise SmartFormatError("%s: empty file" % path)

    magic_raw = blob[:4]
    if magic_raw == MAGIC_DEM:
        magic = "DEM"
    elif magic_raw == MAGIC_SH3:
        magic = "SH3"
    else:
        magic = magic_raw.decode("latin-1", "replace").rstrip("\x00") or "<empty>"

    header = blob[4:0x40].split(b"\x00", 1)[0].decode("latin-1", "replace")

    raw_len = None
    len_off = LEN_OFFSET.get(magic_raw)
    if len_off is not None and len(blob) >= len_off + 4:
        raw_len = struct.unpack_from("<I", blob, len_off)[0] or None

    data, z_off = _inflate(blob, magic_raw)
    return {
        "path": path,
        "magic": magic,
        "header": header,
        "raw_len": raw_len,
        "z_offset": z_off,
        "data": data,
    }


def _inflate(blob, magic_raw):
    """Inflate the single zlib stream.

    Tries the family offset first, then falls back to scanning 0x40..0x200 for a
    plausible zlib header, because the container header length has varied
    between Micro/WIN SMART builds (the DEM header is 0x44, the SH3 one 0x70,
    and probe files have been seen with other lengths).
    """
    candidates = []
    off = Z_OFFSET.get(magic_raw)
    if off is not None:
        candidates.append(off)
    limit = min(0x200, max(0x40, len(blob) - 8))
    for i in range(0x40, limit):
        if i not in candidates and blob[i] == 0x78 and blob[i + 1] in (
            0x01, 0x5E, 0x9C, 0xDA,
        ):
            candidates.append(i)

    last_err = None
    for off in candidates:
        if off >= len(blob):
            continue
        try:
            data = zlib.decompress(blob[off:])
        except zlib.error as exc:      # pragma: no cover - defensive
            last_err = exc
            continue
        return data, off
    raise SmartFormatError(
        "no inflatable zlib stream found (tried offsets %r): %s"
        % (candidates[:8], last_err)
    )


# --------------------------------------------------------------------------
# body scanners
# --------------------------------------------------------------------------

_ASCII_RUN = re.compile(rb"[\x20-\x7e]{4,}")

#: POU directory record.  Name is anything but NUL (ASCII or GBK), 1..16 bytes;
#: the trailing "01 02 00" and the type word are what make the record unique.
_POU_REC = re.compile(rb"\x02\x00(..)([^\x00]{1,16})\x00\x01\x02\x00(..)", re.S)
_POU_TYPE = {8: "MAIN", 4: "SBR", 2: "INT"}

#: Data-object region section head.
#:   4b 00 00 00 | 02 | <n> 00 | <7|8> 88 13 00 00 | ...
#: group(1) = object count, group(2) = family marker byte (08 SH3 / 07 DEM).
#: The wildcard is essential: DEM files carry 07, and hard-coding 08 makes the
#: whole DEM family look like it has no data objects.
_OBJ_SECTION = re.compile(rb"\x4b\x00\x00\x00\x02(.)\x00(.)\x88\x13\x00\x00", re.S)

#: Data-object name record: <tag> | uint16 LE len | name | 00
#: tag is 05 (SH3) or 02/03 (DEM) - it is NOT a type discriminator.
_OBJ_NAME = re.compile(rb"[\x02\x03\x05]\x00(..)([A-Za-z0-9_\x80-\xff]{1,16})\x00", re.S)

#: name conventions seen in the corpus.  Used for the db/page guess only.
_DB_NAME = re.compile(r"^(USER\d+|DB\d+|AIDB\d*)$")

#: weak byte-level evidence used by classify_data_object()
_EV_TITLE_DB = b"DATA BLOCK COMMENTS"
_EV_DB_SIG_A = b"\x06\x00\x00\x00\x02\x01\x00"
_EV_PAGE_SIG_B = b"\x06\x00\x00\x00\x02\x00\x00"
_EV_DB_SIG_0030 = b"\x00\x30\x00\x00"

_VERSION_R = re.compile(r"R\d{2}\.\d{2}\.\d{2}[_\.]\d{2}\.\d{2}\.\d{2}\.\d{2}")
_VERSION_V = re.compile(r"V\d{2}\.\d{2}\.\d{2}_\d{2}\.\d{2}\.\d{2}\.\d{2}")
_VERSION_NUM = re.compile(r"\b\d+\.\d+\.\d+\.\d+\b")
_GUID = re.compile(r"se_[0-9a-f]{32}")
_CPU = re.compile(rb"CPU[ \t][A-Z0-9][A-Z0-9 ]{1,20}")


def _dec(raw):
    """Decode a POU / data-object name: GBK first (Chinese block names are
    legal and common), then latin-1 as a lossless fallback."""
    try:
        return raw.decode("gbk")
    except UnicodeDecodeError:
        return raw.decode("latin-1", "replace")


def _pou_table(data):
    """Parse the authoritative POU directory.

    Returns (records, count_field) where records is a list of
    {"name", "raw", "type", "type_name", "offset"} and count_field is the
    uint32 in the table header (or None when the table is absent).
    """
    anchor = data.find(b"POU Symbols")
    if anchor < 0:
        return [], None

    # The count header is the first ff ff ff ff after the label.
    hdr = data.find(b"\xff\xff\xff\xff", anchor)
    if hdr < 0 or hdr + 8 > len(data):
        return [], None
    n = struct.unpack_from("<I", data, hdr + 4)[0]
    if n > 4096:                        # implausible -> damaged table
        return [], None

    records = []
    for m in _POU_REC.finditer(data, hdr + 8):
        type_code = struct.unpack_from("<H", m.group(3))[0]
        if type_code not in _POU_TYPE:
            continue
        records.append(
            {
                "name": _dec(m.group(2)),
                "raw": m.group(2),
                "type": type_code,
                "type_name": _POU_TYPE[type_code],
                "offset": m.start(),
            }
        )
        if len(records) >= n:
            break
    return records, n


def classify_data_object(name, body=b""):
    """Guess whether a named data object is a data block or an HMI data page.

    Returns (kind, evidence) where kind is "db", "page" or "unknown" and
    evidence is a dict of the weak signals that were actually observed.

    The *structure* of a data block and of an HMI data page is identical, so
    this is a name-convention judgement decorated with byte-level evidence.
    Over the sample corpus the two name sets are disjoint and the name rule is
    exact; the evidence flags are reported only so a caller can see how much
    support the guess had.  A "page" verdict is NOT proof that no DB exists.
    """
    body = body[:0x400]
    evidence = {
        "title": _EV_TITLE_DB in body,
        "sig_db_a": _EV_DB_SIG_A in body,
        "sig_page_b": _EV_PAGE_SIG_B in body,
        "sig_0030": _EV_DB_SIG_0030 in body,
    }
    if _DB_NAME.match(name):
        return "db", evidence
    # name does not follow the DB convention: it is a page unless the body
    # carries DB-only evidence and no page evidence at all.
    if (evidence["title"] or evidence["sig_db_a"]) and not evidence["sig_page_b"]:
        return "unknown", evidence
    return "page", evidence


def _data_objects(data):
    """Enumerate the named data objects (data blocks + HMI data pages).

    Returns (objects, section_info).  Every object is:
        {"name", "raw", "offset", "kind", "evidence"}
    section_info is {"n", "family_marker", "section_offset"} or None.
    See the module docstring for why the enumeration is anchored on the section
    head and why kind is a name-convention guess.
    """
    m = _OBJ_SECTION.search(data)
    if not m:
        # no section head -> the project has no data objects.  A "USER1"
        # string may still be present; it is the default-DB placeholder.
        return [], None

    n = m.group(1)[0]
    if n == 0:
        return [], {"n": 0, "family_marker": m.group(2)[0], "section_offset": m.start()}

    objects = []
    for rec in _OBJ_NAME.finditer(data, m.start()):
        ln = struct.unpack_from("<H", rec.group(1))[0]
        raw = rec.group(2)
        if ln != len(raw):
            continue
        objects.append({"name": _dec(raw), "raw": raw, "offset": rec.start()})
        if len(objects) >= n:
            break

    # second pass: classify with the body window that follows each record
    for i, obj in enumerate(objects):
        start = obj["offset"]
        end = objects[i + 1]["offset"] if i + 1 < len(objects) else min(
            len(data), start + 0x800
        )
        kind, evidence = classify_data_object(obj["name"], data[start:end])
        obj["kind"] = kind
        obj["evidence"] = evidence

    return objects, {
        "n": n,
        "family_marker": m.group(2)[0],
        "section_offset": m.start(),
    }


def scan(data):
    """Extract every semantic fact this module knows how to read from an
    inflated .smart body.

    Returns a dict:
        {
          "pou":       [ {"name","raw","type","type_name","offset"}, ... ],
          "pou_count": int | None,       # count field of the POU table header
          "db":        [ {"name","raw","offset","kind","evidence"}, ... ],
          "db_count":  int | None,       # count field of the object section
          "db_section": {"n","family_marker","section_offset"} | None,
          "data_blocks": [names],        # subset of db with kind == "db"
          "data_pages":  [names],        # subset of db with kind != "db"
          "cpu":       "CPU ST40" | None,
          "guid":      "se_..." | None,
          "versions":  [ ... ],          # every R##/V## schema banner, deduped
          "app_version": "4.0.0.46" | None,
          "project_name": str | None,
          "strings":   [ "..." ],        # all printable ASCII runs, len >= 4
        }

    Reliability (see the module docstring for the full argument):
      * "pou" is authoritative - it comes from the POU directory table.
      * "db" is structurally authoritative as a *set of named data objects*
        (the enumeration is exact), but the db/page split is name based only.
      * "cpu"/"guid"/"project_name"/"app_version" are plain-text anchors; they
        are reliable when present, but a project may legitimately omit the
        GUID or the project name.
    """
    pous, pou_n = _pou_table(data)
    objects, obj_info = _data_objects(data)

    strings = [s.decode("latin-1") for s in _ASCII_RUN.findall(data)]

    # app version: first "d.d.d.d" in the head area
    app_version = None
    for cand in _VERSION_NUM.findall(data[:0x200].decode("latin-1", "replace")):
        if cand.count(".") == 3:
            app_version = cand
            break

    # project name: the 2-byte-length-prefixed string that follows the app
    # version record near the head of the body.  Anchored on the version so it
    # survives the variable header layout.
    project_name = None
    if app_version:
        av = app_version.encode("ascii")
        at = data.find(av, 0, 0x200)
        if at >= 0:
            p = at + len(av) + 1            # skip the NUL terminator
            while p + 2 <= len(data) and data[p:p + 2] == b"\x00\x00":
                p += 2
            if p + 2 <= len(data):
                ln = struct.unpack_from("<H", data, p)[0]
                raw = data[p + 2:p + 2 + ln]
                if 0 < ln <= 64 and raw and all(32 <= c < 127 for c in raw):
                    project_name = raw.decode("ascii")

    versions = []
    text = data.decode("latin-1", "replace")
    for rx in (_VERSION_R, _VERSION_V):
        for v in rx.findall(text):
            if v not in versions:
                versions.append(v)

    cpu = None
    m = _CPU.search(data)
    if m:
        cpu = m.group().decode("latin-1").rstrip()

    gm = _GUID.search(text)

    return {
        "pou": pous,
        "pou_count": pou_n,
        "db": objects,
        "db_count": obj_info["n"] if obj_info else 0,
        "db_section": obj_info,
        "data_blocks": [o["name"] for o in objects if o["kind"] == "db"],
        "data_pages": [o["name"] for o in objects if o["kind"] != "db"],
        "cpu": cpu,
        "guid": gm.group() if gm else None,
        "versions": versions,
        "app_version": app_version,
        "project_name": project_name,
        "strings": strings,
    }


# --------------------------------------------------------------------------
# CLI
# --------------------------------------------------------------------------

def _fmt_info(path, container, info):
    out = []
    out.append("file        : %s" % os.path.abspath(path))
    out.append("size        : %d bytes on disk" % os.path.getsize(path))
    out.append("magic       : %s  (header %r)" % (container["magic"], container["header"]))
    out.append(
        "zlib @      : %#06x   inflated %d bytes   declared %s"
        % (
            container["z_offset"],
            len(container["data"]),
            container["raw_len"] if container["raw_len"] is not None else "n/a",
        )
    )
    if container["raw_len"] and container["raw_len"] != len(container["data"]):
        out.append("  !! declared length != inflated length (container damaged?)")
    out.append("app version : %s" % (info["app_version"] or "?"))
    out.append("project     : %s" % (info["project_name"] or "<none>"))
    out.append("cpu         : %s" % (info["cpu"] or "<none>"))
    out.append("guid        : %s" % (info["guid"] or "<none>"))
    out.append("schema      : %s" % (", ".join(info["versions"]) or "<none>"))

    if info["pou_count"] is None:
        out.append("POU table   : <absent>  (this build carries no POU directory)")
    else:
        out.append(
            "POU table   : %d declared, %d parsed"
            % (info["pou_count"], len(info["pou"]))
        )
        for p in info["pou"]:
            out.append("  %-4s %-14s @%#08x" % (p["type_name"], p["name"], p["offset"]))

    sec = info.get("db_section")
    if not info["db"]:
        out.append("data objs   : <none>")
    else:
        out.append(
            "data objs   : %d declared, %d parsed  (section @%#08x, family marker %#04x)"
            % (
                info["db_count"],
                len(info["db"]),
                sec["section_offset"] if sec else -1,
                sec["family_marker"] if sec else 0,
            )
        )
        for o in info["db"]:
            ev = o.get("evidence") or {}
            marks = "".join(
                k for k in ("title", "sig_db_a", "sig_0030") if ev.get(k)
            ) or "-"
            out.append(
                "  %-4s %-14s @%#08x  evidence=%s"
                % (o["kind"], o["name"], o["offset"], marks)
            )

    out.append("ascii strs  : %d runs (len >= 4)" % len(info["strings"]))
    return "\n".join(out)


def main(argv=None):
    ap = argparse.ArgumentParser(
        prog="smartcheck.py",
        description="Read-only semantic validator for STEP 7-Micro/WIN SMART .smart files.",
    )
    sub = ap.add_subparsers(dest="cmd", required=True)

    p_info = sub.add_parser("info", help="print a structural summary")
    p_info.add_argument("file")

    p_check = sub.add_parser(
        "check", help="verify that named POUs / data blocks exist (exit 0/1)"
    )
    p_check.add_argument("file")
    p_check.add_argument("--pou", action="append", default=[], metavar="NAME",
                         help="required program block name (MAIN, SBR_0, ...), repeatable")
    p_check.add_argument("--db", action="append", default=[], metavar="NAME",
                         help="required data object name (DB1, USER1, ...), repeatable")
    p_check.add_argument("-q", "--quiet", action="store_true",
                         help="only report failures")

    args = ap.parse_args(argv)

    try:
        container = parse(args.file)
    except (OSError, SmartFormatError) as exc:
        print("ERROR: %s" % exc, file=sys.stderr)
        return 2

    info = scan(container["data"])

    if args.cmd == "info":
        print(_fmt_info(args.file, container, info))
        return 0

    # ---- check ----
    pou_names = {p["name"] for p in info["pou"]}
    obj_names = {o["name"] for o in info["db"]}
    db_names = {o["name"] for o in info["db"] if o["kind"] == "db"}

    failures = []
    for want in args.pou:
        if want in pou_names:
            if not args.quiet:
                print("OK    pou  %s" % want)
        else:
            failures.append(("pou", want))
            print("MISS  pou  %s" % want)

    for want in args.db:
        if want in db_names:
            if not args.quiet:
                print("OK    db   %s" % want)
        elif want in obj_names:
            # present, but the name does not follow the DB naming convention:
            # most likely an HMI data page that shares the same layout.
            failures.append(("db", want))
            print("MISS  db   %s  (a data object of that name exists but looks "
                  "like an HMI data page, not a DB)" % want)
        else:
            failures.append(("db", want))
            print("MISS  db   %s" % want)

    if info["pou_count"] is None and args.pou:
        print("note: this project has no POU directory table", file=sys.stderr)

    if failures:
        print("\n%d check(s) failed" % len(failures))
        return 1
    if not args.quiet:
        print("\nall %d check(s) passed" % (len(args.pou) + len(args.db)))
    return 0


if __name__ == "__main__":
    sys.exit(main())
