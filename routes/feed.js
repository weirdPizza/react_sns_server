const express = require('express');
const router = express.Router(); // 기존 서버랑 연결 안끊기게 해주는 역할
const oracledb = require("oracledb");
const multer = require('multer');
const fs = require("fs");
const fsPromise = require("fs/promises");
const { randomUUID } = require("crypto"); // 무작위 문자열? 생성
require('dotenv').config();

let connection;
router.setConnection = (conn) => {
    connection = conn;
}

// uploads 폴더가 없으면 생성
fs.mkdirSync("uploads/", { recursive: true });


// 파일 저장 경로 및 파일명 설정
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, "uploads/");
    },
    filename: (req, file, cb) => {
        // 한글 파일명이 깨지는 환경에서 사용
        const decodedName = Buffer.from(file.originalname, "latin1").toString("utf8");

        // 파일 이름이 중복되지 않도록 고유한 값 추가
        cb(null, Date.now() + "-" + randomUUID() + "-" + decodedName);
    }
});

const upload = multer({
    storage,
    limits: {
        files: 10, // 파일 개수는 최대 한 번에 10개
        fileSize: 10 * 1024 * 1024
    }
});

// 피드 등록 및 파일 업로드
router.post("/", upload.array("file"), async (req, res) => {
    const { userId, title, content } = req.body;
    const files = req.files || [];


    try {
        // 1. 피드 등록
        const result = await connection.execute(
            `INSERT INTO TBL_FEED(ID, USERID, TITLE, CONTENT)
             VALUES(FEED_SEQ.NEXTVAL, :userId, :title, :content)
             RETURNING ID INTO :feedId`,
            //  방금 insert한 값을 되돌려 받는 RETURNING이라 함
            {
                userId, title, content, 
                feedId: {
                    dir: oracledb.BIND_OUT,
                    type: oracledb.NUMBER
                }
            },
            { autoCommit: false }
            // feed 이미지에도 넣어야 해서 일단 commint false해 둠
        );

        // 2. 방금 등록한 피드의 PK 가져오기
        const feedId = result.outBinds.feedId[0];

        // 3. 업로드된 파일 정보를 하나씩 DB에 저장
        for (let file of files) {
            let filename = file.filename;
            let destination = file.destination;

            await connection.execute(
                `INSERT INTO TBL_FEED_IMG
                 VALUES(FEED_IMG_SEQ.NEXTVAL, :feedId, :filename, :destination)`,
                [feedId, filename,"/"+destination+filename],
                { autoCommit: false }
            );
        }

        // 4. 모든 INSERT가 성공하면 COMMIT
        await connection.commit();

        res.json({
            message: "추가되었습니다.",
            success: true,
            feedId: feedId
        });

    } catch (error) {
        console.error("error => ", error);

        // 5. 오류가 발생하면 DB 작업을 모두 취소(롤백)
        if (connection) {
            await connection.rollback().catch(console.error);
        }

        // 6. 이미 업로드된 실제 파일들도 삭제
        for (let file of files) {
            await fsPromise.unlink(file.path).catch(console.error);
        }

        res.status(500).json({
            message: "에러가 발생했습니다.",
            success: false
        });

    } 
});

// ====== comment start =======
router.get("/comment", async (req, res) => {
    const {feedId, userId} = req.query;
    try {
        let query = `
        SELECT C.*, DECODE(L.COMMENTID, NULL, 0, 1) SELECTED, NVL(LIKE_CNT, 0) LIKE_CNT FROM TBL_FEED_COMMENT C
        LEFT JOIN TBL_COMMENT_LIKE L 
        ON C.COMMENTID = L.COMMENTID AND L.USERID = '${userId}'
        LEFT JOIN (
            SELECT COMMENTID, COUNT(*) AS LIKE_CNT
            FROM TBL_COMMENT_LIKE
            GROUP BY COMMENTID
        ) T ON C.COMMENTID = T.COMMENTID
        WHERE FEEDID = ${feedId}
        ORDER BY C.COMMENTID ASC
        `;
        let result = await connection.execute(query);
        const columnNames = result.metaData.map(column => column.name);
        //console.log(columnNames);
        // 쿼리 결과를 JSON 형태로 변환
        const rows = result.rows.map(row => {
        // 각 행의 데이터를 컬럼명에 맞게 매핑하여 JSON 객체로 변환
            const obj = {};
            columnNames.forEach((columnName, index) => {
                obj[columnName] = row[index];
            });
            return obj;
        });

        return res.json({
            success : true,
            commentList : rows,
            message : "조회 성공!"
        });
    } catch (error) {
        console.error(error,"에러 발생!"),
        res.status(500).json({
            message : "서버 에러!",
            success : false
        });
    }
});

router.post('/comment', async (req, res) => {
  const { feedId, userId, content } = req.body;

  try {
    await connection.execute(
      `INSERT INTO TBL_FEED_COMMENT VALUES(FEED_COMMENT_SEQ.NEXTVAL, :feedId, :userId, :content, SYSDATE)`, // 문자열이든 숫자든 :stuNo 같이 :로 자동변환해줌.
      [feedId, userId, content],
      { autoCommit: true }
    );
    res.json({
        success : true,
        message : "등록되었습니다."
    });
  } catch (error) {
    console.error('에러 발생!', error);
    res.status(500).json({
        success: false,
        message : "서버 오류로 인해 회원가입에 실패하였습니다. 나중에 다시 시도해주세요."
    });
  }
});

router.post('/comment/like', async (req, res) => {
  const { commentId, userId, kind } = req.body;

  try {
    let query = ``;
    if(kind == "I") {
        query = `
            INSERT INTO TBL_COMMENT_LIKE VALUES(${commentId}, '${userId}', SYSDATE)
        `;
    }else{
        query = `
            DELETE FROM TBL_COMMENT_LIKE WHERE COMMENTID = ${commentId} AND USERID = '${userId}'
        `;
    }

    await connection.execute(
      query,
      [],
      { autoCommit: true }
    );
    res.json({
        success : true,
        message : "성공"
    });
  } catch (error) {
    console.error('에러 발생!', error);
    res.status(500).json({
        success: false,
        message : "서버 오류로 인해 실패하였습니다. 나중에 다시 시도해주세요."
    });
  }
});


//======= comment end =======

router.get("/:userId", async (req, res) => {
    const {userId} = req.params;
    try {
        let query = `
SELECT F.*, I.*, DECODE(L.FEEDID, NULL, 0, 1) SELECTED, NVL(LIKE_CNT,0) LIKE_CNT FROM TBL_FEED F
INNER JOIN TBL_FEED_IMG I 
ON FEEDID = ID
LEFT JOIN TBL_FEED_LIKE L
ON F.ID = L.FEEDID AND L.USERID = '${userId}'
LEFT JOIN (
SELECT FEEDID, COUNT(*) LIKE_CNT FROM TBL_FEED_LIKE
GROUP BY FEEDID
) T ON F.ID = T.FEEDID
        `;
        let result = await connection.execute(query);
        const columnNames = result.metaData.map(column => column.name);
        //console.log(columnNames);
        // 쿼리 결과를 JSON 형태로 변환
        const rows = result.rows.map(row => {
        // 각 행의 데이터를 컬럼명에 맞게 매핑하여 JSON 객체로 변환
            const obj = {};
            columnNames.forEach((columnName, index) => {
                obj[columnName] = row[index];
            });
            return obj;
        });

        return res.json({
            success : true,
            list : rows,
            message : "조회 성공!"
        });
    } catch (error) {
        console.error(error,"에러 발생!"),
        res.status(500).json({
            message : "서버 에러!",
            success : false
        });
    }
})

router.post('/like', async (req, res) => {
  const { feedId, userId, kind } = req.body;

  try {
    let query = ``;
    if(kind == "I") {
        query = `
            INSERT INTO TBL_FEED_LIKE VALUES(${feedId}, '${userId}', SYSDATE)
        `;
    }else{
        query = `
            DELETE FROM TBL_FEED_LIKE WHERE FEEDID = ${feedId} AND USERID = '${userId}'
        `;
    }

    await connection.execute(
      query,
      [],
      { autoCommit: true }
    );
    res.json({
        success : true,
        message : "성공"
    });
  } catch (error) {
    console.error('에러 발생!', error);
    res.status(500).json({
        success: false,
        message : "서버 오류로 인해 실패하였습니다. 나중에 다시 시도해주세요."
    });
  }
});


module.exports = router;