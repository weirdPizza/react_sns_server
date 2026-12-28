const express = require('express');
const router = express.Router(); // 기존 서버랑 연결 안끊기게 해주는 역할
require('dotenv').config();

let connection;
router.setConnection = (conn) => {
    connection = conn;
}

router.get("/:userId", async (req, res) => {
    const {userId} = req.params;
    try {
        let query = `
SELECT * FROM TBL_FEED F
INNER JOIN TBL_FEED_IMG I 
ON FEEDID = ID
WHERE USERID = '${userId}'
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


module.exports = router;